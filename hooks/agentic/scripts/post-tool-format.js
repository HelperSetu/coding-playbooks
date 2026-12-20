/**
 * PostToolUse Lifecycle Hook: Best-Effort Code Formatter
 * Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0) — Star if useful.
 */
'use strict';

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

function readStdin() {
  try {
    return fs.readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

function tryFormat(cmd, args) {
  execFileSync(cmd, args, {
    stdio: 'ignore',
    timeout: 10000,
    windowsHide: true,
  });
}

function run() {
  const input = readStdin();
  if (!input) {
    process.stdout.write('{}\n');
    return;
  }

  let payload;
  try {
    payload = JSON.parse(input);
  } catch {
    process.stdout.write('{}\n');
    return;
  }

  const filePath = payload?.toolCall?.args?.Path || payload?.tool_input?.file_path;
  if (!filePath || !fs.existsSync(filePath)) {
    process.stdout.write('{}\n');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const prettierExts = new Set([
    '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs',
    '.json', '.css', '.scss', '.md', '.astro', '.yaml', '.yml',
  ]);

  try {
    if (ext === '.dart') {
      tryFormat('dart', ['format', filePath]);
    } else if (ext === '.py') {
      tryFormat('ruff', ['format', filePath]);
    } else if (prettierExts.has(ext)) {
      const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
      tryFormat(npxCmd, ['--no-install', 'prettier', '--write', '--ignore-unknown', filePath]);
    }
  } catch {
    // Formatting is best-effort and must never crash or block the agent loop.
  }

  process.stdout.write('{}\n');
}

run();
