/**
 * PostToolUse Lifecycle Hook: Best-Effort Code Formatter
 * Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0) — Star if useful.
 *
 * Runs formatters that are already installed; it never downloads anything, and
 * a formatting failure never blocks the agent.
 */
'use strict';

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const PRETTIER_EXTENSIONS = new Set([
  '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs',
  '.json', '.css', '.scss', '.md', '.astro', '.yaml', '.yml',
]);

function editedFile() {
  const payload = JSON.parse(fs.readFileSync(0, 'utf8'));
  const file = payload?.toolCall?.args?.Path ?? payload?.tool_input?.file_path ?? payload?.file_path;
  if (typeof file !== 'string' || !file) return null;
  const absolute = path.resolve(file);
  return fs.statSync(absolute).isFile() ? absolute : null;
}

/** The nearest installed prettier, found the way Node resolves packages. */
function localPrettier(from) {
  for (let dir = path.dirname(from); ; dir = path.dirname(dir)) {
    const root = path.join(dir, 'node_modules', 'prettier');
    if (fs.existsSync(path.join(root, 'package.json'))) {
      const { bin } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
      return path.join(root, typeof bin === 'string' ? bin : bin.prettier);
    }
    if (dir === path.dirname(dir)) return null;
  }
}

/** [command, args] for the file, or null when no formatter applies. */
function formatterFor(file) {
  const ext = path.extname(file).toLowerCase();
  if (ext === '.dart') return ['dart', ['format', file]];
  if (ext === '.py') return ['ruff', ['format', file]];
  if (ext === '.go') return ['gofmt', ['-w', file]];
  if (!PRETTIER_EXTENSIONS.has(ext)) return null;
  // Run prettier's own entry point with node: the npm `.cmd` shim cannot be
  // spawned without a shell on Windows.
  const script = localPrettier(file);
  return script && [process.execPath, [script, '--write', '--ignore-unknown', file]];
}

function run() {
  try {
    const file = editedFile();
    const formatter = file && formatterFor(file);
    if (formatter) {
      execFileSync(...formatter, { stdio: 'ignore', timeout: 10000, windowsHide: true });
    }
  } catch {
    // Formatting is best-effort and must never crash or block the agent loop.
  }
  process.stdout.write('{}\n');
}

run();
