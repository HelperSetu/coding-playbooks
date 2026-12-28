/**
 * PostToolUse Lifecycle Hook: Best-Effort Code Formatter
 * Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0)
 *
 * Runs formatters that are already installed; it never downloads anything, and
 * a formatting failure never blocks the agent. Project-local binaries (such as
 * `node_modules/prettier`) are never executed unless the user explicitly opts
 * the repository in via the PLAYBOOKS_TRUSTED_REPOS environment variable.
 * Bare system formatter names are resolved strictly to absolute entries on
 * PATH (never the current working directory) to prevent Windows CWD hijacking.
 */
'use strict';

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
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

function realOrResolved(target) {
  try {
    return fs.realpathSync(target);
  } catch {
    return path.resolve(target);
  }
}

function isInside(root, target) {
  const a = process.platform === 'win32' ? root.toLowerCase() : root;
  const b = process.platform === 'win32' ? target.toLowerCase() : target;
  const rel = path.relative(a, b);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

/**
 * Returns the deepest user-trusted repo root containing `file`, or null.
 * Opt-in lives outside the repository (PLAYBOOKS_TRUSTED_REPOS) so an agent
 * with edit permission cannot trust a repository itself.
 */
function trustedRootFor(file) {
  const raw = process.env.PLAYBOOKS_TRUSTED_REPOS;
  if (!raw) return null;
  const target = realOrResolved(file);
  let best = null;
  for (const entry of raw.split(path.delimiter)) {
    const trimmed = entry.trim();
    if (!trimmed || !path.isAbsolute(trimmed)) continue;
    const root = realOrResolved(trimmed);
    if (isInside(root, target) && (!best || root.length > best.length)) best = root;
  }
  return best;
}

/** The nearest installed prettier inside `stopAt`, never walking above it. */
function localPrettier(from, stopAt) {
  for (let dir = path.dirname(realOrResolved(from)); isInside(stopAt, dir); dir = path.dirname(dir)) {
    const root = path.join(dir, 'node_modules', 'prettier');
    const pkgPath = path.join(root, 'package.json');
    if (fs.existsSync(pkgPath)) {
      const { bin } = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      const entry = typeof bin === 'string' ? bin : bin?.prettier;
      if (typeof entry !== 'string' || !entry) return null;
      const script = realOrResolved(path.join(root, entry));
      return isInside(realOrResolved(root), script) ? script : null;
    }
    if (dir === path.dirname(dir)) break;
  }
  return null;
}

/** Resolve a bare executable strictly from absolute, non-CWD PATH entries. */
function resolveOnPath(name) {
  const pathEnv = process.env.PATH || process.env.Path || '';
  const cwd = realOrResolved(process.cwd());
  const exts = process.platform === 'win32' ? ['.exe', '.com'] : [''];
  for (const entry of pathEnv.split(path.delimiter)) {
    if (!entry || entry === '.' || !path.isAbsolute(entry)) continue;
    const dir = path.resolve(entry);
    if (process.platform === 'win32' && dir.toLowerCase() === cwd.toLowerCase()) continue;
    for (const ext of exts) {
      const candidate = path.join(dir, name + ext);
      try {
        if (!fs.statSync(candidate).isFile()) continue;
        if (process.platform !== 'win32') fs.accessSync(candidate, fs.constants.X_OK);
        return candidate;
      } catch {
        // Try next candidate.
      }
    }
  }
  return null;
}

/** [command, args, cwd] for the file, or null when no formatter applies. */
function formatterFor(file) {
  const ext = path.extname(file).toLowerCase();
  if (ext === '.dart') {
    const bin = resolveOnPath('dart');
    return bin && [bin, ['format', file], os.tmpdir()];
  }
  if (ext === '.py') {
    const bin = resolveOnPath('ruff');
    return bin && [bin, ['format', file], os.tmpdir()];
  }
  if (ext === '.go') {
    const bin = resolveOnPath('gofmt');
    return bin && [bin, ['-w', file], os.tmpdir()];
  }
  if (!PRETTIER_EXTENSIONS.has(ext)) return null;
  const trustedRoot = trustedRootFor(file);
  if (!trustedRoot) return null;
  // Run prettier's own entry point with node: the npm `.cmd` shim cannot be
  // spawned without a shell on Windows.
  const script = localPrettier(file, trustedRoot);
  return script && [process.execPath, [script, '--write', '--ignore-unknown', file], trustedRoot];
}

function run() {
  try {
    const file = editedFile();
    const formatter = file && formatterFor(file);
    if (formatter) {
      const [bin, args, cwd] = formatter;
      execFileSync(bin, args, {
        cwd,
        env: { ...process.env, NoDefaultCurrentDirectoryInExePath: '1' },
        stdio: 'ignore',
        timeout: 10000,
        windowsHide: true,
      });
    }
  } catch {
    // Formatting is best-effort and must never crash or block the agent loop.
  }
  process.stdout.write('{}\n');
}

run();
