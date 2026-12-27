// PostToolUse formatter: runs the project's own tools, never downloads, never fails.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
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

const hook = (payload, cwd) => {
  const res = run(process.execPath, [HOOK], { input: JSON.stringify(payload), cwd });
  assert.equal(res.code, 0, res.out);
  assert.equal(res.stdout.trim(), '{}');
};

describe('post-tool formatter', () => {
  const shapes = {
    'claude/gemini': (file) => ({ tool_input: { file_path: file } }),
    antigravity: (file) => ({ toolCall: { args: { Path: file } } }),
    cursor: (file) => ({ file_path: file }),
  };

  for (const [agent, payload] of Object.entries(shapes)) {
    it(`formats the edited file with the local prettier (${agent})`, (t) => {
      const dir = project(t);
      const file = write(dir, 'src/a.ts', '');
      hook(payload(file), dir);
      assert.equal(read(dir, 'src/a.ts'), 'formatted\n');
    });
  }

  it('resolves a relative path and a name that looks like an option', (t) => {
    const dir = project(t);
    write(dir, '--evil.js', '');
    hook({ tool_input: { file_path: '--evil.js' } }, dir);
    assert.equal(read(dir, '--evil.js'), 'formatted\n');
  });

  it('does nothing without a local formatter, a file, or a parsable payload', (t) => {
    const dir = tmpDir(t);
    const file = write(dir, 'a.ts', 'x');
    hook({ tool_input: { file_path: file } }, dir);
    hook({ tool_input: { file_path: path.join(dir, 'missing.ts') } }, dir);
    hook({ tool_input: { file_path: dir } }, dir);
    hook({}, dir);
    assert.equal(run(process.execPath, [HOOK], { input: 'nope' }).stdout.trim(), '{}');
    assert.equal(read(dir, 'a.ts'), 'x');
  });
});
