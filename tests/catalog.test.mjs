// The repository must pass its own drift check, and the check must catch drift.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { check, main, toTsv, write as regenerate } from '../scripts/catalog.mjs';
import { ROOT, read, repo, run, tmpDir, write } from './helpers.mjs';

const VERSION = '1.0.0';
const BASE = `https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v${VERSION}`;

/** A minimal consistent repository that each test then breaks in one way. */
function fixture(t) {
  const dir = tmpDir(t);
  const catalog = {
    version: VERSION,
    items: [{ kind: 'rule', id: 'a', defaultTarget: '.', basePrefix: 'rules/',
      files: ['rules/a.md'], rawUrl: `${BASE}/rules/a.md`, tags: [], description: 'A.' }],
  };
  write(dir, 'catalog.json', JSON.stringify(catalog));
  write(dir, 'catalog.tsv', toTsv(catalog));
  write(dir, 'plugin.json', JSON.stringify({ version: VERSION }));
  write(dir, 'CHANGELOG.md', `## [${VERSION}]\n`);
  write(dir, 'README.md', `All 1 playbooks. [rule](./rules/a.md) ${BASE}/rules/a.md\n`);
  write(dir, 'rules/a.md', '# A\n');
  for (const empty of ['agents', 'hooks', 'skills', 'templates', 'workflows']) {
    fs.mkdirSync(path.join(dir, empty));
  }
  return { dir, catalog };
}

const save = (dir, catalog) => {
  write(dir, 'catalog.json', JSON.stringify(catalog));
  write(dir, 'catalog.tsv', toTsv(catalog));
};

describe('catalog check', () => {
  it('passes on this repository', () => {
    assert.deepEqual(check(ROOT).problems, []);
  });

  it('passes on a consistent fixture', (t) => {
    assert.deepEqual(check(fixture(t).dir).problems, []);
  });

  const breakages = {
    'stale TSV': [/catalog\.tsv is stale/, ({ dir }) => write(dir, 'catalog.tsv', '# old\n')],
    'missing file': [/missing file/, ({ dir }) => fs.rmSync(path.join(dir, 'rules/a.md'))],
    'unlisted file': [/not in the catalog: rules\/b\.md/, ({ dir }) => write(dir, 'rules/b.md', 'b')],
    'broken link': [/broken link/, ({ dir }) => write(dir, 'README.md', '[x](./nope.md)\n')],
    'old version pin': [/pins v0\.9\.0/, ({ dir }) =>
      write(dir, 'README.md', 'uses: HelperSetu/coding-playbooks/.github/workflows/s.yml@v0.9.0\n')],
    'wrong count': [/says 7 entries/, ({ dir }) => write(dir, 'README.md', 'All 7 playbooks\n')],
    'dead raw URL': [/raw URL to a missing file/, ({ dir }) =>
      write(dir, 'llms.txt', `${BASE}/rules/gone.md\n`)],
    'plugin version': [/versions differ/, ({ dir }) => write(dir, 'plugin.json', '{"version":"0"}')],
    'no release notes': [/no section/, ({ dir }) => write(dir, 'CHANGELOG.md', '# Changes\n')],
    'duplicate entry': [/duplicate entry/, ({ dir, catalog }) => {
      catalog.items.push({ ...catalog.items[0] });
      save(dir, catalog);
    }],
    'path traversal': [/unsafe path/, ({ dir, catalog }) => {
      catalog.items[0].files = ['rules/a.md:../a.md'];
      save(dir, catalog);
    }],
    'stale rawUrl and unsafe target': [/stale rawUrl/, ({ dir, catalog }) => {
      Object.assign(catalog.items[0], { rawUrl: 'x', defaultTarget: '/etc', description: 'a\tb' });
      save(dir, catalog);
    }],
    'no destination': [/has no destination/, ({ dir, catalog }) => {
      catalog.items[0].basePrefix = 'other/';
      save(dir, catalog);
    }],
  };

  for (const [name, [expected, breakIt]] of Object.entries(breakages)) {
    it(`catches: ${name}`, (t) => {
      const context = fixture(t);
      breakIt(context);
      const { problems } = check(context.dir);
      assert.ok(problems.some((p) => expected.test(p)), problems.join('\n'));
    });
  }

  it('--write repairs the generated files', (t) => {
    const { dir, catalog } = fixture(t);
    catalog.items[0].rawUrl = 'stale';
    write(dir, 'catalog.json', JSON.stringify(catalog));
    write(dir, 'catalog.tsv', '');
    regenerate(dir);
    assert.deepEqual(check(dir).problems, []);
    assert.match(read(dir, 'catalog.tsv'), /^rule\ta\t/m);
  });

  it('exit codes: usage, failure, success', (t) => {
    const { dir } = fixture(t);
    t.mock.method(console, 'log', () => {});
    t.mock.method(console, 'error', () => {});
    assert.equal(main([], dir), 2);
    assert.equal(main(['--check'], dir), 0);
    assert.equal(main(['--write'], dir), 0);
    write(dir, 'rules/b.md', 'b');
    assert.equal(main(['--check'], dir), 1);
    assert.equal(run(process.execPath, [repo('scripts/catalog.mjs'), '--check'], { cwd: ROOT }).code, 0);
  });
});
