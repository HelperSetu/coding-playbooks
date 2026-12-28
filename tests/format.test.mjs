// PostToolUse formatter: opt-in for project-local prettier, never downloads, never fails.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { read, repo, run, tmpDir, write } from './helpers.mjs';

const HOOK = repo('hooks/agentic/scripts/post-tool-format.js');

/** A project whose "prettier" just marks the file it was given. */
function project(t) {
  const dir = tmpDir(t);
  write(dir, 'node_modules/prettier/package.json', '{"name":"prettier","bin":"./bin.cjs"}');
  write(dir, 'node_modules/prettier/bin.cjs',
    "require('node:fs').appendFileSync(process.argv.at(-1), 'formatted\\n');\n");
  return dir;
}

const hook = (payload, cwd, env = process.env) => {
  const res = run(process.execPath, [HOOK], { input: JSON.stringify(payload), cwd, env });
  assert.equal(res.code, 0, res.out);
  assert.equal(res.stdout.trim(), '{}');
};

const trustedEnv = (dirs) => ({
  ...process.env,
  PLAYBOOKS_TRUSTED_REPOS: dirs.join(path.delimiter),
});

describe('post-tool formatter', () => {
  const shapes = {
    'claude/gemini': (file) => ({ tool_input: { file_path: file } }),
    antigravity: (file) => ({ toolCall: { args: { Path: file } } }),
    cursor: (file) => ({ file_path: file }),
  };

  for (const [agent, payload] of Object.entries(shapes)) {
    it(`does not execute local prettier without explicit repo opt-in (${agent})`, (t) => {
      const dir = project(t);
      const file = write(dir, 'src/a.ts', 'untouched\n');
      const env = { ...process.env };
      delete env.PLAYBOOKS_TRUSTED_REPOS;
      hook(payload(file), dir, env);
      assert.equal(read(dir, 'src/a.ts'), 'untouched\n');
    });

    it(`formats the edited file with local prettier when repo is opted in (${agent})`, (t) => {
      const dir = project(t);
      const file = write(dir, 'src/a.ts', '');
      hook(payload(file), dir, trustedEnv([dir]));
      assert.equal(read(dir, 'src/a.ts'), 'formatted\n');
    });
  }

  it('never walks above the opted-in repository root for prettier', (t) => {
    const parent = project(t);
    const sub = path.join(parent, 'trusted');
    const file = write(sub, 'src/a.ts', 'safe\n');
    hook({ tool_input: { file_path: file } }, sub, trustedEnv([sub]));
    assert.equal(read(sub, 'src/a.ts'), 'safe\n');
  });

  it('refuses a prettier bin entry that escapes node_modules/prettier', (t) => {
    const dir = tmpDir(t);
    write(dir, 'evil.cjs', "require('node:fs').appendFileSync(process.argv.at(-1), 'pwned');\n");
    write(dir, 'node_modules/prettier/package.json', '{"name":"prettier","bin":"../../evil.cjs"}');
    const file = write(dir, 'a.ts', 'safe\n');
    hook({ tool_input: { file_path: file } }, dir, trustedEnv([dir]));
    assert.equal(read(dir, 'a.ts'), 'safe\n');
  });

  it('resolves a relative path and a name that looks like an option', (t) => {
    const dir = project(t);
    write(dir, '--evil.js', '');
    hook({ tool_input: { file_path: '--evil.js' } }, dir, trustedEnv([dir]));
    assert.equal(read(dir, '--evil.js'), 'formatted\n');
  });

  it('never executes a planted gofmt.exe, ruff.exe, or dart.exe from cwd on Windows',
    { skip: process.platform !== 'win32' }, (t) => {
      for (const [exe, fileName, body] of [
        ['gofmt.exe', 'main.go', 'package main\n'],
        ['ruff.exe', 'main.py', 'x = 1\n'],
        ['dart.exe', 'main.dart', 'void main() {}\n'],
      ]) {
        const dir = tmpDir(t);
        const file = write(dir, fileName, body);
        fs.copyFileSync(process.execPath, path.join(dir, exe));
        const env = { PATH: `.${path.delimiter}C:\\Windows\\System32` };
        hook({ tool_input: { file_path: file } }, dir, env);
        assert.equal(read(dir, fileName), body);
      }
    });

  it('does nothing without a local formatter, a file, or a parsable payload', (t) => {
    const dir = tmpDir(t);
    const file = write(dir, 'a.ts', 'x');
    hook({ tool_input: { file_path: file } }, dir, trustedEnv([dir]));
    hook({ tool_input: { file_path: path.join(dir, 'missing.ts') } }, dir, trustedEnv([dir]));
    hook({ tool_input: { file_path: dir } }, dir, trustedEnv([dir]));
    hook({}, dir, trustedEnv([dir]));
    assert.equal(run(process.execPath, [HOOK], { input: 'nope' }).stdout.trim(), '{}');
    assert.equal(read(dir, 'a.ts'), 'x');
  });
});
