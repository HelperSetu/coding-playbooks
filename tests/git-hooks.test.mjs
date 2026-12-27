// End-to-end: install the hooks into a scratch repository and run real commits.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, SECRETS, SH, gitRepo, posix, repo, run, tmpDir, write } from './helpers.mjs';

/** Install the way the catalog does: hook files side by side in .git/hooks. */
function install(dir) {
  const hooks = path.join(dir, '.git/hooks');
  fs.mkdirSync(hooks, { recursive: true });
  const files = {
    'pre-commit': 'hooks/git/pre-commit',
    'sanitize-scan.sh': 'scripts/sanitize-scan.sh',
    'commit-msg': 'hooks/git/commit-msg',
  };
  for (const [name, src] of Object.entries(files)) {
    fs.copyFileSync(repo(src), path.join(hooks, name));
    fs.chmodSync(path.join(hooks, name), 0o755);
  }
}

function setup(t) {
  const ctx = gitRepo(t);
  install(ctx.dir);
  write(ctx.dir, 'README.md', 'hello\n');
  ctx.git('add', '-A');
  ctx.git('commit', '-q', '-m', 'chore: initial commit');
  return ctx;
}

const commit = ({ git }) => {
  try {
    git('commit', '-q', '-m', 'test: a change');
    return { ok: true, out: '' };
  } catch (err) {
    return { ok: false, out: `${err.stdout}${err.stderr}` };
  }
};

describe('git pre-commit hook', () => {
  it('lets a clean commit through', (t) => {
    const ctx = setup(t);
    write(ctx.dir, 'a.txt', 'fine\n');
    ctx.git('add', '-A');
    assert.equal(commit(ctx).ok, true);
  });

  it('blocks a secret in a file whose name contains spaces', (t) => {
    const ctx = setup(t);
    write(ctx.dir, 'my config file.txt', `${SECRETS['stripe live secret key']}\n`);
    ctx.git('add', '-A');
    const res = commit(ctx);
    assert.equal(res.ok, false, 'commit should be blocked');
    assert.match(res.out, /my config file\.txt/);
  });

  it('scans the staged content, not the working tree', (t) => {
    const ctx = setup(t);
    write(ctx.dir, 'scripts/sanitize-scan.sh', fs.readFileSync(repo('scripts/sanitize-scan.sh')));
    fs.chmodSync(path.join(ctx.dir, 'scripts/sanitize-scan.sh'), 0o755);
    ctx.git('add', '-A');
    write(ctx.dir, 'a.txt', `${SECRETS['slack bot token']}\n`);
    ctx.git('add', 'a.txt');
    write(ctx.dir, 'a.txt', 'cleaned up but not re-staged\n');
    assert.equal(commit(ctx).ok, false);
  });

  it('scans a file that was renamed and modified', (t) => {
    const ctx = setup(t);
    write(ctx.dir, 'old.txt', `${'line of ordinary text\n'.repeat(50)}`);
    ctx.git('add', '-A');
    ctx.git('commit', '-q', '-m', 'chore: add file');
    ctx.git('mv', 'old.txt', 'new.txt');
    fs.appendFileSync(path.join(ctx.dir, 'new.txt'), `${SECRETS['anthropic api key']}\n`);
    ctx.git('add', '-A');
    assert.equal(commit(ctx).ok, false);
  });

  it('blocks a staged env file', (t) => {
    const ctx = setup(t);
    write(ctx.dir, '.env', 'A=1\n');
    ctx.git('add', '-f', '.env');
    assert.equal(commit(ctx).ok, false);
  });

  it('fails closed when its scanner is missing', (t) => {
    const ctx = setup(t);
    fs.rmSync(path.join(ctx.dir, '.git/hooks/sanitize-scan.sh'));
    write(ctx.dir, 'a.txt', 'fine\n');
    ctx.git('add', '-A');
    assert.equal(commit(ctx).ok, false);
  });
});

describe('git commit-msg hook', () => {
  it('rejects a too-short subject and accepts a normal one', (t) => {
    const ctx = setup(t);
    write(ctx.dir, 'a.txt', 'fine\n');
    ctx.git('add', '-A');
    assert.throws(() => ctx.git('commit', '-q', '-m', 'wip'));
    ctx.git('commit', '-q', '-m', 'docs: add a file');
  });

  it('skips leading blank and comment lines', (t) => {
    const ctx = setup(t);
    write(ctx.dir, 'a.txt', 'fine\n');
    ctx.git('add', '-A');
    write(ctx.dir, '.git/msg', '# comment\n\nfix: real subject\n');
    ctx.git('commit', '-q', '-F', '.git/msg', '--cleanup=strip');
  });
});

describe('committed file modes', () => {
  it('marks every script meant to be run directly as executable', () => {
    const listing = run('git', ['ls-files', '-s', 'hooks/git', 'scripts', 'templates/husky-pre-commit',
      'hooks/agentic/scripts/pre-tool-guard.sh'], { cwd: ROOT }).stdout;
    const notExecutable = listing.trim().split('\n')
      .map((line) => line.split(/\s+/))
      .filter(([mode, , , file]) => /(\.sh|hooks\/git\/[^.]+|husky-pre-commit)$/.test(file) && mode !== '100755')
      .map(([, , , file]) => file);
    assert.deepEqual(notExecutable, []);
  });
});

// Run through the shell directly as well, so the coverage run can see them.
describe('git hooks invoked directly', () => {
  const sh = (cwd, script, ...args) => run(SH, [posix(repo(script)), ...args], { cwd });

  it('pre-commit scans with the repository scanner when run from hooks/git', (t) => {
    const ctx = setup(t);
    write(ctx.dir, 'a.txt', `${SECRETS['stripe live secret key']}\n`);
    ctx.git('add', 'a.txt');
    assert.equal(sh(ctx.dir, 'hooks/git/pre-commit').code, 1);
    ctx.git('reset', '-q', 'a.txt');
    assert.equal(sh(ctx.dir, 'hooks/git/pre-commit').code, 0);
  });

  it('commit-msg allows merges, warns on long subjects and rejects short ones', (t) => {
    const dir = tmpDir(t);
    const check = (message) => {
      write(dir, 'msg', `${message}\n`);
      return sh(dir, 'hooks/git/commit-msg', 'msg');
    };
    assert.equal(check("Merge branch 'x'").code, 0);
    assert.match(check(`docs: ${'x'.repeat(80)}`).out, /WARN/);
    assert.equal(check('fix').code, 1);
    assert.equal(check('# only a comment').code, 1);
  });
});
