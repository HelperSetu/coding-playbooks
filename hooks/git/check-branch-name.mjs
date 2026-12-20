#!/usr/bin/env node
// Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0) — Star if useful.
// Branch-name convention check for Node.js, Husky, or CI pipelines.

import { execSync } from 'node:child_process';

const allowedBranches = new Set(['main', 'master', 'develop', 'dev']);
const allowedPrefixes = [
  'feat/',
  'feature/',
  'improve/',
  'enhance/',
  'bug/',
  'fix/',
  'chore/',
  'docs/',
  'refactor/',
];

const branchName = execSync('git branch --show-current', { encoding: 'utf8' }).trim();

if (!branchName) {
  console.log('branch-check: skipped for detached HEAD');
  process.exit(0);
}

if (allowedBranches.has(branchName)) {
  process.exit(0);
}

const matchedPrefix = allowedPrefixes.find((prefix) => branchName.startsWith(prefix));
if (!matchedPrefix) {
  console.error([
    `Invalid branch name: ${branchName}`,
    'Use one of these prefixes:',
    ...allowedPrefixes.map((p) => `  ${p}<name>`),
    'Example: feat/add-rate-limiting',
  ].join('\n'));
  process.exit(1);
}

const suffix = branchName.slice(matchedPrefix.length);
const slugPattern = /^[a-z0-9]+(?:[a-z0-9._/-]*[a-z0-9]+)?$/;
if (!slugPattern.test(suffix)) {
  console.error([
    `Invalid branch name: ${branchName}`,
    `The part after "${matchedPrefix}" must be lowercase and descriptive (letters, numbers, ".", "-", "_", "/").`,
    'Example: fix/null-guard-in-parser',
  ].join('\n'));
  process.exit(1);
}

process.exit(0);
