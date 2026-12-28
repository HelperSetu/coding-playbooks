// Per-agent input/output contracts, parser edge cases and the sh/ps1 launchers.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { SH, powershell, psArgs, repo, run, tmpDir, write } from './helpers.mjs';

const require = createRequire(import.meta.url);
const { evaluate } = require('../hooks/agentic/scripts/guard/evaluate.js');
const { broadKind } = require('../hooks/agentic/scripts/guard/paths.js');

const GUARD = repo('hooks/agentic/scripts/pre-tool-safety.js');
const BAD = 'git reset --hard';

const call = (payload, ...args) =>
  run(process.execPath, [GUARD, ...args], { input: JSON.stringify(payload) });
const json = (res) => JSON.parse(res.stdout);

describe('agent adapters', () => {
  const claude = (command) => ({
    hook_event_name: 'PreToolUse',
    tool_name: 'Bash',
    tool_input: { command },
  });

  it('claude-code asks, and stays silent when the command is fine', () => {
    const asked = json(call(claude(BAD), '--format=claude-code')).hookSpecificOutput;
    assert.equal(asked.permissionDecision, 'ask');
    assert.equal(asked.hookEventName, 'PreToolUse');
    assert.match(asked.permissionDecisionReason, /reset/);
    assert.equal(call(claude('git status'), '--format=claude-code').stdout, '');
  });

  it('codex denies, because its hooks cannot ask', () => {
    const out = json(call(claude(BAD), '--format=codex')).hookSpecificOutput;
    assert.equal(out.permissionDecision, 'deny');
    assert.ok(out.permissionDecisionReason.length > 0);
    assert.equal(call(claude('ls'), '--format=codex').stdout, '');
  });

  it('cursor reads the top-level command and always answers', () => {
    assert.equal(json(call({ command: BAD }, '--format=cursor')).permission, 'ask');
    assert.equal(json(call({ command: 'ls' }, '--format=cursor')).permission, 'allow');
  });

  it('gemini denies with a reason', () => {
    const payload = { tool_name: 'run_shell_command', tool_input: { command: BAD } };
    assert.equal(json(call(payload, '--format=gemini')).decision, 'deny');
    payload.tool_input.command = 'ls';
    assert.equal(call(payload, '--format=gemini').stdout, '');
  });

  it('antigravity reads toolCall.args.CommandLine', () => {
    const payload = { toolCall: { name: 'run_command', args: { CommandLine: BAD } } };
    assert.equal(json(call(payload, '--format=antigravity')).decision, 'force_ask');
    payload.toolCall.args.CommandLine = 'ls';
    assert.equal(json(call(payload)).decision, 'allow');
  });

  it('asks when a shell tool call carries no readable command', () => {
    for (const payload of [{ tool_name: 'Bash', tool_input: {} }, { toolCall: { name: 'run_command' } }]) {
      assert.equal(json(call(payload)).decision, 'force_ask', JSON.stringify(payload));
    }
    assert.equal(json(call({ tool_name: 'Edit', tool_input: { file_path: 'a' } })).decision, 'allow');
  });

  it('inspects array and object commands rather than ignoring them', () => {
    assert.equal(json(call({ tool_input: { command: ['git', 'push', '-f'] } })).decision, 'force_ask');
    const asObject = { toolCall: { arguments: { cmd: 'DROP TABLE users' } } };
    assert.equal(json(call(asObject)).decision, 'force_ask');
  });

  it('blocks with exit 2 on an unknown format', () => {
    const res = call(claude('ls'), '--format=nope');
    assert.equal(res.code, 2);
  });
});

describe('command parsing', () => {
  const asks = [
    'echo "$(git push -f)"',
    'echo `rm -rf /`',
    "bash <<'EOF'\nrm -rf /\nEOF",
    'bash <<-EOF\n\tgit reset --hard\n\tEOF',
    "psql mydb <<SQL\nDROP TABLE users;\nSQL",
    'cat > x <<EOF\n$(git clean -fdx)\nEOF',
    'echo hi > out.txt; rm -rf /',
    'ls 2>&1 | tee log && git push --force',
    'ls &>/dev/null; rm -rf ~',
    'if true; then rm -rf /; fi',
    '{ rm -rf /; }',
    'timeout -k 5 10 git push -f',
    'nohup nice -n 5 rm -rf / &',
    'echo x > /dev/sda',
    '\\rm -rf /',
    '"C:\\Program Files\\Git\\bin\\git.exe" push --force',
    'git \\\n  reset --hard',
    'powershell -EncodedCommand ZQBjAGgAbwA=',
    'iex "Remove-Item -Recurse -Force C:\\"',
    'find . -type f -delete',
    'xargs rm -rf < list.txt',
    'rm -rf --no-preserve-root /x/y/z',
    'format C:',
    'docker exec -itu root db rm -rf /',
    'docker exec -ituroot db rm -rf /',
    'docker exec -itw /srv db rm -rf /',
    'docker exec -it --user=root db rm -rf /',
    "ssh prod -t 'rm -rf /'",
    'ssh prod -- rm -rf /',
    "ssh -4p 2222 prod 'rm -rf /'",
    "ssh -p2222 prod 'rm -rf /'",
    'git restore -p',
    'git restore --patch',
    'git checkout -B x origin/x',
    'git checkout -qB x origin/x',
    'git checkout -p',
    'git checkout --patch',
    'git switch -C x origin/x',
    'git switch --force-create x origin/x',
    'gh api -X=DELETE',
    'gh api -X=DELETE repos/o/r',
    'gh api -iX DELETE repos/o/r',
    'gh api -iX=DELETE repos/o/r',
    "find . -name '?*' -delete",
    "find . -name '*?' -delete",
    "find . -path './?*' -delete",
    "find . -regex '.+' -delete",
  ];
  const allows = [
    'git commit -m "$(cat <<\'EOF\'\ndocs: warn about git reset --hard and rm -rf /\nEOF\n)"',
    "cat > notes.md <<'EOF'\nNever run rm -rf / or DROP TABLE.\nEOF",
    '# rm -rf /',
    'ls # git push -f',
    'rm -rf build > /dev/null 2>&1',
    'rm -rf dist 2>/dev/null',
    'echo done 2> /dev/null',
    'dd if=/dev/zero of=/dev/null count=1',
    'timeout 30 npm test',
    'sudo -u deploy systemctl restart app',
    'docker exec -itu root db ls -la',
    'docker exec -itw /srv db ls -la',
    "ssh prod -t 'ls -la'",
    'ssh prod -- ls -la',
    'git checkout -qb feat origin/main',
    'git restore -p --staged',
    'git restore -Sp',
    'gh api -X=GET repos/o/r',
    'gh api repos/o/r -- -X=DELETE',
    'find . -name "?foo*" -delete',
    'find . -name "?" -delete',
  ];
  for (const command of asks) {
    it(`asks: ${JSON.stringify(command)}`, () => assert.ok(evaluate(command)));
  }
  for (const command of allows) {
    it(`allows: ${JSON.stringify(command)}`, () => assert.equal(evaluate(command), null));
  }

  it('terminates on deeply nested and unterminated input', () => {
    assert.doesNotThrow(() => evaluate(`${'$('.repeat(200)}ls`));
    assert.doesNotThrow(() => evaluate('echo "unterminated'));
    assert.doesNotThrow(() => evaluate('cat <<EOF\nno terminator'));
  });
});

describe('delete targets', () => {
  const broad = ['/', '/*', 'C:\\', 'c:/Windows', '/c/', '/mnt/c/Users', '~', '~/Documents', '$HOME/*',
    '${HOME}', '$env:USERPROFILE', '%SystemRoot%', '$SystemDrive/', '$PWD', '$(pwd)', '.', './*', '**',
    '../..', '..', 'sub/../..', '.git', 'repo/.git', '$X/', '/Users/name', '$TMPDIR'];
  const narrow = ['', 'build', './build', 'node_modules/', '/tmp/x', '/var/www/app/cache', '~/a/b',
    '$HOME/.cache/pip', '$DIR', '$DIR/build', '$TMPDIR/x', '../sibling', 'C:\\work\\app\\dist', '*.log'];

  it('flags broad targets only', () => {
    assert.deepEqual(broad.filter((path) => !broadKind(path)), []);
    assert.deepEqual(narrow.filter((path) => broadKind(path)), []);
  });
});

describe('launcher scripts', () => {
  const payload = (command) => JSON.stringify({ tool_input: { command } });
  const launchers = { sh: [SH, [repo('hooks/agentic/scripts/pre-tool-guard.sh')]] };
  if (powershell) {
    launchers.ps1 = [powershell, psArgs(repo('hooks/agentic/scripts/pre-tool-guard.ps1'))];
  }

  for (const [name, [cmd, args]] of Object.entries(launchers)) {
    it(`${name} launcher reaches the same rules`, () => {
      const decide = (command) => json(run(cmd, args, { input: payload(command) })).decision;
      assert.equal(decide('rm -fr /'), 'force_ask');
      assert.equal(decide('git status'), 'allow');
    });
  }

  it('sh launcher fails closed when node is unavailable', (t) => {
    const dir = tmpDir(t);
    const script = write(dir, 'guard.sh', fs.readFileSync(repo('hooks/agentic/scripts/pre-tool-guard.sh')));
    const env = { PLAYBOOKS_NODE: 'no-such-node-binary' };
    const options = { input: payload('ls'), env: { ...process.env, ...env } };
    assert.equal(json(run(SH, [script], options)).decision, 'force_ask');
    assert.equal(run(SH, [script, '--format=claude-code'], options).code, 2);
  });
});

describe('ps1 launcher without node', { skip: !powershell }, () => {
  it('fails closed', () => {
    const input = JSON.stringify({ tool_input: { command: 'ls' } });
    const options = { input, env: { ...process.env, PLAYBOOKS_NODE: 'no-such-node-binary' } };
    const launch = (...args) =>
      run(powershell, psArgs(repo('hooks/agentic/scripts/pre-tool-guard.ps1'), ...args), options);
    assert.equal(json(launch()).decision, 'force_ask');
    assert.equal(launch('--format=claude-code').code, 2);
  });
});

describe('installed layout', () => {
  it('still runs inside a project whose package.json says "type": "module"', (t) => {
    const dir = tmpDir(t);
    write(dir, 'package.json', '{ "type": "module" }\n');
    fs.cpSync(repo('hooks/agentic/scripts'), `${dir}/.agents/scripts`, { recursive: true });
    const res = run(process.execPath, [`${dir}/.agents/scripts/pre-tool-safety.js`], {
      input: JSON.stringify({ tool_input: { command: BAD } }),
    });
    assert.equal(res.code, 0, res.out);
    assert.equal(json(res).decision, 'force_ask');
  });
});
