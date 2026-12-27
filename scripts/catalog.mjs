#!/usr/bin/env node
// Keeps the catalog and the documentation in step with the files.
// Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0)
//
// catalog.json is the source of truth.
//   node scripts/catalog.mjs --write   regenerate catalog.tsv and rawUrl fields
//   node scripts/catalog.mjs --check   fail if anything has drifted (CI)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPOSITORY = 'HelperSetu/coding-playbooks';
const PUBLISHED_DIRS = ['agents', 'hooks', 'rules', 'skills', 'templates', 'workflows'];
const TSV_HEADER = '# kind\tid\tdefault_target\tbase_prefix\tfiles_csv\tdescription';

const source = (spec) => spec.split(':')[0];

export const toTsv = (catalog) =>
  `${[TSV_HEADER, ...catalog.items.map((item) =>
    [item.kind, item.id, item.defaultTarget, item.basePrefix, item.files.join(','),
      item.description].join('\t'))].join('\n')}\n`;

const rawUrl = (version, item) =>
  `https://raw.githubusercontent.com/${REPOSITORY}/v${version}/${source(item.files[0])}`;

const unsafe = (value) => /^[/~]|[\\:]|(^|\/)\.\.(\/|$)/.test(value);

function walk(root, dir) {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const rel = `${dir}/${entry.name}`;
    if (entry.name === 'node_modules' || entry.name === '__pycache__') return [];
    return entry.isDirectory() ? walk(root, rel) : [rel];
  });
}

function checkItems(root, catalog, problem) {
  const ids = new Set();
  const listed = new Set();
  for (const item of catalog.items) {
    const key = `${item.kind} ${item.id}`;
    if (ids.has(key)) problem(`duplicate entry: ${key}`);
    ids.add(key);
    if (item.rawUrl !== rawUrl(catalog.version, item)) problem(`stale rawUrl: ${key}`);
    if (item.defaultTarget !== '.' && unsafe(item.defaultTarget)) problem(`unsafe target: ${key}`);
    if (/[\t\n]/.test(item.description)) problem(`description breaks the TSV: ${key}`);
    for (const spec of item.files) {
      const [src, dest] = spec.split(':');
      listed.add(src);
      if (!fs.existsSync(path.join(root, src))) problem(`${key}: missing file ${src}`);
      if (dest === undefined && !src.startsWith(item.basePrefix)) {
        problem(`${key}: ${src} is outside ${item.basePrefix} and has no destination`);
      }
      if (unsafe(src) || (dest !== undefined && unsafe(dest))) problem(`${key}: unsafe path ${spec}`);
    }
  }
  for (const file of PUBLISHED_DIRS.flatMap((dir) => walk(root, dir))) {
    if (!listed.has(file)) problem(`not in the catalog: ${file}`);
  }
}

/** Relative links, pinned versions and counts in the Markdown and llms.txt. */
function checkDocs(root, catalog, problem) {
  const docs = ['README.md', 'llms.txt', 'CONTRIBUTING.md', 'SECURITY.md',
    ...['docs', ...PUBLISHED_DIRS].filter((dir) => fs.existsSync(path.join(root, dir)))
      .flatMap((dir) => walk(root, dir)).filter((file) => file.endsWith('.md'))];
  const pin = new RegExp(
    `${REPOSITORY}(?:/|/blob/|\\.git@|[^\\s)\`'"]*@)(v\\d+\\.\\d+\\.\\d+)`, 'g');
  for (const doc of docs.filter((file) => fs.existsSync(path.join(root, file)))) {
    const text = fs.readFileSync(path.join(root, doc), 'utf8');
    for (const [, version] of text.matchAll(pin)) {
      // Decision records and release notes may cite earlier releases.
      if (!doc.startsWith('docs/adr/') && version !== `v${catalog.version}`) {
        problem(`${doc}: pins ${version}, the catalog is v${catalog.version}`);
      }
    }
    for (const [, count] of text.matchAll(/\bAll (\d+)\b/g)) {
      if (Number(count) !== catalog.items.length) {
        problem(`${doc}: says ${count} entries, the catalog has ${catalog.items.length}`);
      }
    }
    for (const [, link] of text.matchAll(/\]\((?!https?:|mailto:|#)([^)\s]+)\)/g)) {
      const target = path.join(root, path.dirname(doc), link.split('#')[0]);
      if (!fs.existsSync(target)) problem(`${doc}: broken link ${link}`);
    }
    for (const [, rel] of text.matchAll(
      new RegExp(`raw\\.githubusercontent\\.com/${REPOSITORY}/v[\\d.]+/([\\w./-]+)`, 'g'))) {
      if (!fs.existsSync(path.join(root, rel.replace(/\.$/, '')))) {
        problem(`${doc}: raw URL to a missing file ${rel}`);
      }
    }
  }
}

export function check(root) {
  const problems = [];
  const problem = (message) => problems.push(message);
  const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
  const catalog = JSON.parse(read('catalog.json'));
  checkItems(root, catalog, problem);
  if (read('catalog.tsv').replace(/\r\n/g, '\n') !== toTsv(catalog)) {
    problem('catalog.tsv is stale: run node scripts/catalog.mjs --write');
  }
  if (JSON.parse(read('plugin.json')).version !== catalog.version) {
    problem('plugin.json and catalog.json versions differ');
  }
  if (!read('CHANGELOG.md').includes(`## [${catalog.version}]`)) {
    problem(`CHANGELOG.md has no section for ${catalog.version}`);
  }
  checkDocs(root, catalog, problem);
  return { problems, count: catalog.items.length };
}

export function write(root) {
  const file = path.join(root, 'catalog.json');
  const catalog = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const item of catalog.items) item.rawUrl = rawUrl(catalog.version, item);
  fs.writeFileSync(file, `${JSON.stringify(catalog, null, 2)}\n`);
  fs.writeFileSync(path.join(root, 'catalog.tsv'), toTsv(catalog));
}

export function main(args, root) {
  if (args.includes('--write')) write(root);
  else if (!args.includes('--check')) {
    console.error('Usage: node scripts/catalog.mjs --check | --write');
    return 2;
  }
  const { problems, count } = check(root);
  for (const message of problems) console.error(`[FAIL] ${message}`);
  if (problems.length) return 1;
  console.log(`Validated ${count} catalog entries and the documentation.`);
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2), process.cwd());
}
