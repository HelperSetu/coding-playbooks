// use.sh and use.ps1 end to end against a local copy of this repository.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { ROOT, SECRETS, SH, gitRepo, posix, powershell, psArgs, repo, run, runAsync, tmpDir, write, read } from './helpers.mjs';

const catalog = JSON.parse(fs.readFileSync(repo('catalog.json'), 'utf8'));
let server;
let base;
/** Extra or replaced responses, keyed by path. */
const overrides = new Map();

before(async () => {
  server = http.createServer((req, res) => {
    const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).slice(1);
    const file = path.join(ROOT, rel);
    const body = overrides.has(rel)
      ? overrides.get(rel)
      : file.startsWith(ROOT) && fs.existsSync(file) && fs.readFileSync(file);
    if (body === false || body === null) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' }).end(body);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const installers = {
  'use.sh': (cwd, { kind, id, list, force, targetDir, print }) =>
    runAsync(SH, [
      posix(repo('scripts/use.sh')), '--base-url', base,
      ...(force ? ['--force'] : []),
      ...(targetDir ? ['--target-dir', targetDir] : []),
      ...(print ? ['--print'] : []),
      ...(list ? ['--list'] : [kind, id]),
    ], { cwd }),
};
if (powershell) {
  installers['use.ps1'] = (cwd, { kind, id, list, force, targetDir, print }) =>
    runAsync(powershell, psArgs(repo('scripts/use.ps1'), '-BaseUrl', base,
      ...(force ? ['-Force'] : []),
      ...(targetDir ? ['-TargetDir', targetDir] : []),
      ...(print ? ['-Print'] : []),
      ...(list ? ['-List'] : ['-Kind', kind, '-Name', id])), { cwd });
}

/** Where the catalog says each file of an entry lands. */
const destinations = (entry) =>
  entry.files.map((spec) => {
    const [src, dest] = spec.split(':');
    const rel = dest ?? src.slice(entry.basePrefix.length);
    return { src, out: path.posix.join(entry.defaultTarget, rel) };
  });

for (const [name, install] of Object.entries(installers)) {
  describe(name, () => {
    it('lists every catalog entry', async (t) => {
      const res = await install(tmpDir(t), { list: true });
      assert.equal(res.code, 0, res.out);
      for (const item of catalog.items) assert.ok(res.out.includes(item.id), item.id);
    });

    it('installs every entry byte for byte where the catalog says', async (t) => {
      for (const entry of catalog.items) {
        const { dir } = gitRepo(t);
        const res = await install(dir, entry);
        assert.equal(res.code, 0, `${entry.kind} ${entry.id}: ${res.out}`);
        for (const { src, out } of destinations(entry)) {
          assert.ok(fs.existsSync(path.join(dir, out)), `${entry.kind} ${entry.id}: missing ${out}`);
          assert.deepEqual(fs.readFileSync(path.join(dir, out)), fs.readFileSync(repo(src)), out);
        }
      }
    });

    it('never overwrites a different file without being told to', async (t) => {
      const dir = tmpDir(t);
      write(dir, 'AGENTS.md', 'our own rules\n');
      const refused = await install(dir, { kind: 'rule', id: 'AGENTS' });
      assert.notEqual(refused.code, 0, refused.out);
      assert.match(refused.out, /AGENTS\.md/);
      assert.equal(read(dir, 'AGENTS.md'), 'our own rules\n');

      const forced = await install(dir, { kind: 'rule', id: 'AGENTS', force: true });
      assert.equal(forced.code, 0, forced.out);
      assert.equal(read(dir, 'AGENTS.md'), fs.readFileSync(repo('rules/AGENTS.md'), 'utf8'));
    });

    it('is idempotent when the file is already current', async (t) => {
      const dir = tmpDir(t);
      for (let i = 0; i < 2; i += 1) {
        assert.equal((await install(dir, { kind: 'rule', id: 'AGENTS' })).code, 0);
      }
    });

    it('writes nothing when any download fails', async (t) => {
      const { dir } = gitRepo(t);
      write(dir, '.git/hooks/pre-commit', 'existing hook\n');
      overrides.set('scripts/sanitize-scan.sh', null);
      t.after(() => overrides.delete('scripts/sanitize-scan.sh'));
      const res = await install(dir, { kind: 'hook', id: 'git/pre-commit', force: true });
      assert.notEqual(res.code, 0, res.out);
      assert.equal(read(dir, '.git/hooks/pre-commit'), 'existing hook\n');
    });

    it('rejects a catalog that tries to write outside the target', async (t) => {
      const dir = tmpDir(t);
      const evil = structuredClone(catalog);
      evil.items = [{ ...evil.items[0], id: 'evil', kind: 'rule', defaultTarget: 'sub',
        basePrefix: 'rules/', files: ['rules/AGENTS.md:../../escaped.md'] }];
      overrides.set('catalog.json', JSON.stringify(evil));
      overrides.set('catalog.tsv', 'rule\tevil\tsub\trules/\trules/AGENTS.md:../../escaped.md\td\n');
      t.after(() => overrides.clear());
      const res = await install(dir, { kind: 'rule', id: 'evil' });
      assert.notEqual(res.code, 0, res.out);
      assert.equal(fs.existsSync(path.join(dir, '..', 'escaped.md')), false);
    });

    it('honours a target directory and can print instead of writing', async (t) => {
      const dir = tmpDir(t);
      const skill = { kind: 'skill', id: 'repo-hygiene' };
      assert.equal((await install(dir, { ...skill, targetDir: '.claude/skills/repo-hygiene' })).code, 0);
      assert.ok(fs.existsSync(path.join(dir, '.claude/skills/repo-hygiene/SKILL.md')));
      const printed = await install(dir, { ...skill, print: true });
      assert.match(printed.out, /name: repo-hygiene/);
      assert.equal(fs.existsSync(path.join(dir, '.agents')), false);
    });

    it('fails on an unknown entry', async (t) => {
      assert.notEqual((await install(tmpDir(t), { kind: 'skill', id: 'nope' })).code, 0);
    });

    it('writes nothing when a directory it needs is a file', async (t) => {
      const dir = tmpDir(t);
      write(dir, '.claude/hooks', 'not a directory\n');
      const res = await install(dir, { kind: 'hook', id: 'agentic/claude-code', force: true });
      assert.notEqual(res.code, 0, res.out);
      assert.equal(fs.existsSync(path.join(dir, '.claude/settings.json')), false);
    });

    it('installs into the folder it was started in when the path has brackets', async (t) => {
      const odd = path.join(tmpDir(t), 'app', '[slug]');
      fs.mkdirSync(odd, { recursive: true });
      const res = await install(odd, { kind: 'skill', id: 'repo-hygiene' });
      assert.equal(res.code, 0, res.out);
      assert.ok(fs.existsSync(path.join(odd, '.agents/skills/repo-hygiene/SKILL.md')), res.out);
    });

    it('produces git hooks that actually run', async (t) => {
      const { dir, git } = gitRepo(t);
      for (const id of ['git/pre-commit', 'git/commit-msg', 'git/branch-name']) {
        assert.equal((await install(dir, { kind: 'hook', id })).code, 0);
      }
      write(dir, 'a.txt', `${SECRETS['stripe live secret key']}\n`);
      git('add', '-A');
      assert.throws(() => git('commit', '-q', '-m', 'test: secret'));
      write(dir, 'a.txt', 'fine\n');
      git('add', '-A');
      git('commit', '-q', '-m', 'test: clean');

      const remote = tmpDir(t, 'pb-remote-');
      run('git', ['init', '-q', '--bare', remote]);
      git('checkout', '-q', '-b', 'Bad_Branch');
      assert.throws(() => git('push', '-q', remote, 'Bad_Branch'), /Invalid branch name/);
      git('checkout', '-q', '-b', 'feat/good-name');
      git('push', '-q', remote, 'feat/good-name');
    });

    it('produces a Husky hook that scans staged files', async (t) => {
      const { dir, git } = gitRepo(t);
      assert.equal((await install(dir, { kind: 'template', id: 'husky-pre-commit' })).code, 0);
      write(dir, 'a b.txt', `${SECRETS['slack bot token']}\n`);
      git('add', 'a b.txt');
      const hook = () => run(SH, ['.husky/pre-commit'], { cwd: dir });
      assert.equal(hook().code, 1, hook().out);
      write(dir, 'a b.txt', 'fine\n');
      git('add', '-A');
      assert.equal(hook().code, 0, hook().out);
    });
  });
}

describe('use.sh command line', () => {
  const use = (cwd, ...args) => runAsync(SH, [posix(repo('scripts/use.sh')), ...args], { cwd });

  it('prints help, and rejects unknown options and missing arguments', async (t) => {
    const dir = tmpDir(t);
    const help = await use(dir, '--help');
    assert.equal(help.code, 0);
    assert.match(help.out, /Usage:/);
    assert.match((await use(dir, '--nope')).out, /Unknown option/);
    assert.equal((await use(dir, '--base-url', base, 'rule')).code, 1);
  });

  it('honours options placed after the kind and id, and rejects extra arguments', async (t) => {
    const dir = tmpDir(t);
    const printed = await use(dir, '--base-url', base, 'skill', 'repo-hygiene', '--print');
    assert.equal(printed.code, 0, printed.out);
    assert.match(printed.out, /name: repo-hygiene/);
    assert.equal(fs.existsSync(path.join(dir, '.agents')), false);
    assert.equal((await use(dir, '--base-url', base, 'skill', 'repo-hygiene', 'extra')).code, 1);
    assert.equal(fs.existsSync(path.join(dir, '.agents')), false);
  });

  it('accepts --repo, --ref and the -- separator', async (t) => {
    const res = await use(tmpDir(t), '--repo', 'owner/name', '--ref', 'v1', '--base-url', base,
      '--print', '--', 'rule', 'AGENTS');
    assert.equal(res.code, 0, res.out);
    assert.match(res.out, /Universal Engineering Rules/);
  });

  it('refuses an absolute default target from the catalog', async (t) => {
    overrides.set('catalog.tsv', 'rule\tevil\t/etc\trules/\trules/AGENTS.md\td\n');
    t.after(() => overrides.clear());
    const res = await use(tmpDir(t), '--base-url', base, 'rule', 'evil');
    assert.notEqual(res.code, 0);
    assert.match(res.out, /unsafe target/);
  });
});
