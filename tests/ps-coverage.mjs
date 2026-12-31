// Runs the tests that drive the PowerShell scripts with line tracing on, and
// fails when coverage drops below the floor.
// Usage: node tests/ps-coverage.mjs   (PS_COVERAGE_FLOOR overrides 90)
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const floor = Number(process.env.PS_COVERAGE_FLOOR ?? 90);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-pscov-'));

const tests = spawnSync(
  process.execPath,
  ['--test', 'tests/scanner.test.mjs', 'tests/scanner-exceptions.test.mjs', 'tests/install.test.mjs', 'tests/guard-adapters.test.mjs'],
  { cwd: root, stdio: 'inherit', env: { ...process.env, PLAYBOOKS_PS_COVERAGE_DIR: dir } },
);

const scripts = new Map();
for (const name of fs.readdirSync(dir)) {
  const record = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
  const key = path.relative(root, record.script).replaceAll('\\', '/');
  if (key.startsWith('..')) continue; // copies made by a test
  const entry = scripts.get(key) ?? { lines: new Set(), hits: new Set() };
  for (const line of [record.lines].flat()) entry.lines.add(line);
  for (const line of [record.hits].flat()) entry.hits.add(Number(line));
  scripts.set(key, entry);
}
fs.rmSync(dir, { recursive: true, force: true });

let total = 0;
let covered = 0;
for (const [script, { lines, hits }] of [...scripts].sort()) {
  const missed = [...lines].filter((line) => !hits.has(line)).sort((a, b) => a - b);
  total += lines.size;
  covered += lines.size - missed.length;
  const percent = (100 * (lines.size - missed.length)) / lines.size;
  console.log(`${percent.toFixed(1).padStart(6)}%  ${script}  missed: ${missed.join(',') || '-'}`);
}
const percent = total ? (100 * covered) / total : 0;
console.log(`PowerShell line coverage: ${percent.toFixed(1)}% (floor ${floor}%)`);
process.exitCode = tests.status === 0 && percent >= floor ? 0 : 1;
