// Lays each agent's bundle out as the catalog installs it, then runs the exact
// command from its configuration file the way that agent documents running it.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { gitRepo, repo, run } from './helpers.mjs';

const catalog = JSON.parse(fs.readFileSync(repo('catalog.json'), 'utf8'));

function installBundle(t, id) {
  const item = catalog.items.find((entry) => entry.kind === 'hook' && entry.id === id);
  const { dir } = gitRepo(t);
  for (const spec of item.files) {
    const [src, dest] = spec.split(':');
    const out = path.join(dir, item.defaultTarget, dest ?? src.slice(item.basePrefix.length));
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.copyFileSync(repo(src), out);
  }
  return dir;
}

const json = (dir, rel) => JSON.parse(fs.readFileSync(path.join(dir, rel), 'utf8'));

function shell(command, cwd, payload, env = {}) {
  const res = run(command, [], {
    cwd, shell: true, input: JSON.stringify(payload), env: { ...process.env, ...env },
  });
  assert.equal(res.code, 0, res.out);
  return res.stdout.trim();
}

const BAD = 'git push origin +main';
const GOOD = 'git status';

describe('agent hook configurations', () => {
  it('claude-code: exec form with CLAUDE_PROJECT_DIR, matching both shell tools', (t) => {
    const dir = installBundle(t, 'agentic/claude-code');
    const config = json(dir, '.claude/settings.json').hooks;
    const [pre] = config.PreToolUse;
    assert.deepEqual(pre.matcher.split('|'), ['Bash', 'PowerShell']);
    assert.equal(pre.hooks[0].onFailure, 'block');
    const invoke = (command) => {
      const { command: bin, args } = pre.hooks[0];
      const argv = args.map((arg) => arg.replace('${CLAUDE_PROJECT_DIR}', dir));
      const input = JSON.stringify({ tool_name: 'Bash', tool_input: { command } });
      return run(bin === 'node' ? process.execPath : bin, argv, { input }).stdout.trim();
    };
    assert.equal(JSON.parse(invoke(BAD)).hookSpecificOutput.permissionDecision, 'ask');
    assert.equal(invoke(GOOD), '');
    const [post] = config.PostToolUse;
    assert.ok(fs.existsSync(post.hooks[0].args[0].replace('${CLAUDE_PROJECT_DIR}', dir)));
  });

  it('codex: the platform command resolves from a subdirectory', (t) => {
    const dir = installBundle(t, 'agentic/codex');
    const [hook] = json(dir, '.codex/hooks.json').hooks.PreToolUse[0].hooks;
    const command = process.platform === 'win32' ? hook.commandWindows : hook.command;
    const sub = path.join(dir, 'src');
    fs.mkdirSync(sub);
    const payload = (value) => ({ tool_name: 'Bash', tool_input: { command: value } });
    assert.equal(JSON.parse(shell(command, sub, payload(BAD))).hookSpecificOutput.permissionDecision,
      'deny');
    assert.equal(shell(command, sub, payload(GOOD)), '');
  });

  it('cursor: project-relative command, fail closed', (t) => {
    const dir = installBundle(t, 'agentic/cursor');
    const { version, hooks } = json(dir, '.cursor/hooks.json');
    assert.equal(version, 1);
    assert.equal(hooks.beforeShellExecution[0].failClosed, true);
    const { command } = hooks.beforeShellExecution[0];
    assert.equal(JSON.parse(shell(command, dir, { command: BAD })).permission, 'ask');
    assert.equal(JSON.parse(shell(command, dir, { command: GOOD })).permission, 'allow');
    assert.equal(shell(hooks.afterFileEdit[0].command, dir, { file_path: 'none' }), '{}');
  });

  it('gemini: millisecond timeouts and a working command', (t) => {
    const dir = installBundle(t, 'agentic/gemini');
    const { hooks } = json(dir, '.gemini/settings.json');
    const [hook] = hooks.BeforeTool[0].hooks;
    assert.ok(hook.timeout >= 1000, 'Gemini timeouts are in milliseconds');
    const payload = (command) => ({ tool_name: 'run_shell_command', tool_input: { command } });
    assert.equal(JSON.parse(shell(hook.command, dir, payload(BAD))).decision, 'deny');
    assert.equal(shell(hook.command, dir, payload(GOOD)), '');
    assert.equal(shell(hooks.AfterTool[0].hooks[0].command, dir, {}), '{}');
  });

  // Antigravity does not document the hook's working directory, so the command
  // has to work from the workspace root and from .agents/.
  for (const cwd of ['.', '.agents']) {
    it(`antigravity: commands work when run from ${cwd}`, (t) => {
      const dir = installBundle(t, 'agentic');
      const config = json(dir, '.agents/hooks.json');
      const [guard] = config['safety-guard'].PreToolUse[0].hooks;
      const at = path.join(dir, cwd);
      const payload = (command) => ({ toolCall: { name: 'run_command', args: { CommandLine: command } } });
      assert.equal(JSON.parse(shell(guard.command, at, payload(BAD))).decision, 'force_ask');
      assert.equal(JSON.parse(shell(guard.command, at, payload(GOOD))).decision, 'allow');
      const [format] = config['code-formatting'].PostToolUse[0].hooks;
      assert.equal(shell(format.command, at, {}), '{}');
    });
  }
});
