// sanitize-scan.sh and sanitize-scan.ps1 must behave identically.
import { describe, it, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  BENIGN, BENIGN_CODE, KEYWORD_SECRETS, KEYWORD_SECRET_VALUE, SH, SECRETS,
  gitRepo, posix, powershell, psArgs, repo, run, tmpDir, write,
} from './helpers.mjs';

const SCANNERS = {
  sh: (dir, env, { staged, cwd } = {}) =>
    run(SH, [posix(repo('scripts/sanitize-scan.sh')), ...(staged ? ['--staged'] : []), posix(dir)], {
      env: { ...process.env, ...env },
      cwd,
    }),
};
if (powershell) {
  SCANNERS.ps1 = (dir, env, { staged, cwd } = {}) =>
    run(powershell, psArgs(repo('scripts/sanitize-scan.ps1'), dir, ...(staged ? ['-Staged'] : [])), {
      env: { ...process.env, ...env },
      cwd,
    });
}

test('a PowerShell interpreter is available wherever CI requires parity', () => {
  if (process.env.REQUIRE_PWSH) assert.ok(powershell, 'pwsh not found but REQUIRE_PWSH is set');
});

for (const [name, scan] of Object.entries(SCANNERS)) {
  describe(`sanitize-scan.${name}`, () => {
    it('detects every supported credential format and never echoes it', (t) => {
      const dir = tmpDir(t);
      const entries = Object.entries(SECRETS);
      entries.forEach(([, value], i) => write(dir, `case-${i}.txt`, `x = "${value}"\n`));
      const { code, out } = scan(dir);
      assert.equal(code, 1, out);
      const missed = entries.filter((_, i) => !new RegExp(`case-${i}\\.txt\\b`).test(out));
      assert.deepEqual(missed.map(([label]) => label), []);
      const leaked = entries.filter(([, value]) => out.includes(value));
      assert.deepEqual(leaked.map(([label]) => label), [], 'matched values must be redacted');
    });

    it('passes placeholders, local dev URLs, ordinary prose and code references', (t) => {
      const dir = tmpDir(t);
      write(dir, 'ok.txt', `${BENIGN.join('\n')}\n`);
      write(dir, 'ok.go', `${BENIGN_CODE.join('\n')}\n`);
      const { code, out } = scan(dir);
      assert.equal(code, 0, out);
    });

    it('reports the line number of a finding', (t) => {
      const dir = tmpDir(t);
      write(dir, 'a.txt', `one\ntwo\n${SECRETS['stripe live secret key']}\n`);
      assert.match(scan(dir).out, /a\.txt:3\b/);
    });

    it('flags committed env files but not examples', (t) => {
      const dir = tmpDir(t);
      write(dir, '.env.example', 'A=1\n');
      write(dir, 'example.env', 'A=1\n');
      write(dir, 'production.env.example', 'DB_PASSWORD=replace-with-local-password\n');
      assert.equal(scan(dir).code, 0);
      write(dir, 'svc/.env.local', 'A=1\n');
      const { code, out } = scan(dir);
      assert.equal(code, 1);
      assert.match(out, /svc\/\.env\.local/);
    });

    it('flags production.env and non-placeholder DB_PASSWORD/JWT_SECRET assignments', (t) => {
      const dbPass = ['super', 'secret', 'value123'].join('');
      const jwtVal = ['myjwt', 'secret', 'value456'].join('');
      const contents = `DB_${'PASSWORD'}=${dbPass}\nJWT_${'SECRET'}=${jwtVal}\n`;

      const envDir = tmpDir(t);
      write(envDir, 'production.env', contents);
      const envRes = scan(envDir);
      assert.equal(envRes.code, 1, envRes.out);
      assert.match(envRes.out, /Committed env file detected: production\.env/);
      assert.match(envRes.out, /production\.env:1: secret-assignment/);
      assert.match(envRes.out, /production\.env:2: secret-assignment/);
      assert.doesNotMatch(envRes.out, new RegExp(`${dbPass}|${jwtVal}`));

      const txtDir = tmpDir(t);
      write(txtDir, 'config.txt', contents);
      const txtRes = scan(txtDir);
      assert.equal(txtRes.code, 1, txtRes.out);
      assert.match(txtRes.out, /config\.txt:1: secret-assignment/);
      assert.match(txtRes.out, /config\.txt:2: secret-assignment/);

      const okDir = tmpDir(t);
      write(okDir, 'config.txt',
        'DB_PASSWORD=${DB_PASSWORD}\nJWT_SECRET=replace-with-local-secret\nAPI_KEY=changeme\n');
      assert.equal(scan(okDir).code, 0);
    });

    it('detects case-insensitive keywords, TOKEN, pk_live_, signing-key/PWD, and Bearer headers', (t) => {
      const dir = tmpDir(t);
      for (const [file, content] of Object.entries(KEYWORD_SECRETS)) write(dir, file, content);
      write(dir, 'multiline.py', `env = """\nDB_${'PASSWORD'}=${KEYWORD_SECRET_VALUE}\n"""\n`);
      write(dir, 'multiline.js', `const env = \`\nDB_${'PASSWORD'}=${KEYWORD_SECRET_VALUE}\n\`;\n`);
      const { code, out } = scan(dir);
      assert.equal(code, 1, out);
      for (const file of Object.keys(KEYWORD_SECRETS)) {
        assert.match(out, new RegExp(`${file}:1:`), `missed ${file}: ${out}`);
      }
      assert.match(out, /signing-and-pwd\.txt:2: secret-assignment/);
      assert.match(out, /multiline\.py:2: secret-assignment/);
      assert.match(out, /multiline\.js:2: secret-assignment/);
      assert.doesNotMatch(out, new RegExp(KEYWORD_SECRET_VALUE));
    });

    it('scans tracked files with spaces and non-ASCII names', (t) => {
      const { dir, git } = gitRepo(t);
      write(dir, 'my notes.txt', `${SECRETS['slack bot token']}\n`);
      write(dir, 'résumé.txt', `${SECRETS['stripe live secret key']}\n`);
      git('add', '-A');
      const { code, out } = scan(dir);
      assert.equal(code, 1, out);
      assert.match(out, /my notes\.txt/);
      assert.match(out, /r.+sum.+\.txt/);
    });

    it('scans a UTF-16 file instead of skipping it as binary', (t) => {
      const dir = tmpDir(t);
      write(dir, 'wide.txt', Buffer.from(`k=${SECRETS['stripe live secret key']}\n`, 'utf16le'));
      assert.equal(scan(dir).code, 1);
    });

    it('fails closed on an invalid custom pattern', (t) => {
      const dir = tmpDir(t);
      write(dir, 'a.txt', 'hello\n');
      write(dir, '.sanitize-patterns', '([unclosed\n');
      const { code, out } = scan(dir);
      assert.equal(code, 2, out);
    });

    it('applies .sanitize-patterns and SANITIZE_EXTRA_PATTERNS, keeping {m,n} intact', (t) => {
      const dir = tmpDir(t);
      write(dir, 'a.txt', 'codename-bluefin\n');
      write(dir, 'b.txt', 'ticket zz1234\n');
      write(dir, '.sanitize-patterns', '# comment\ncodename-[a-z]+\n');
      write(dir, '.sanitizeignore', '.sanitize-patterns\n');
      const { code, out } = scan(dir, { SANITIZE_EXTRA_PATTERNS: 'zz[0-9]{2,6},never-there' });
      assert.equal(code, 1, out);
      assert.match(out, /a\.txt/);
      assert.match(out, /b\.txt/);
    });

    it('honours .sanitizeignore globs and the inline allow marker', (t) => {
      const dir = tmpDir(t);
      write(dir, 'fixtures/x.txt', `${SECRETS['stripe live secret key']}\n`);
      write(dir, 'doc.md', `${SECRETS['unix home path']} <!-- sanitize:allow -->\n`);
      write(dir, '.sanitizeignore', 'fixtures/*\n');
      const { code, out } = scan(dir);
      assert.equal(code, 0, out);
    });

    it('has no hard-coded self-exclusions that would hide a consumer file', (t) => {
      const dir = tmpDir(t);
      write(dir, 'hooks/git/pre-commit', `T=${SECRETS['github classic token']}\n`);
      assert.equal(scan(dir).code, 1);
    });

    it('scans files whose names contain glob metacharacters', (t) => {
      const { dir, git } = gitRepo(t);
      write(dir, 'pages/[id].txt', `${SECRETS['stripe live secret key']}\n`);
      git('add', '-A');
      assert.equal(scan(dir).code, 1);
    });

    it('reads CRLF pattern and ignore files', (t) => {
      const dir = tmpDir(t);
      write(dir, 'a.txt', 'codename-bluefin\n');
      write(dir, 'skip/b.txt', 'codename-bluefin\n');
      write(dir, '.sanitize-patterns', 'codename-[a-z]+\r\n');
      write(dir, '.sanitizeignore', '.sanitize-patterns\r\nskip/*\r\n');
      const { code, out } = scan(dir);
      assert.equal(code, 1, out);
      assert.match(out, /a\.txt/);
      assert.doesNotMatch(out, /skip\/b\.txt/);
    });

    it('scans untracked files that are not ignored', (t) => {
      const { dir } = gitRepo(t);
      write(dir, 'new.txt', `${SECRETS['stripe live secret key']}\n`);
      assert.equal(scan(dir).code, 1);
      write(dir, '.gitignore', 'new.txt\n');
      assert.equal(scan(dir).code, 0);
    });

    it('staged mode reads the index, not the working tree', (t) => {
      const { dir, git } = gitRepo(t);
      write(dir, 'sub dir/a b.txt', `${SECRETS['stripe live secret key']}\n`);
      write(dir, '.env', 'A=1\n');
      write(dir, '.env.example', 'A=1\n');
      git('add', '-A');
      write(dir, 'sub dir/a b.txt', 'cleaned but not re-staged\n');
      write(dir, 'untracked.txt', `${SECRETS['slack bot token']}\n`);
      const { code, out } = scan(dir, {}, { staged: true });
      assert.equal(code, 1, out);
      assert.match(out, /sub dir\/a b\.txt:1\b/);
      assert.match(out, /env file detected: \.env\b/);
      assert.doesNotMatch(out, /untracked|\.env\.example/);

      git('rm', '-q', '-f', '--cached', '.env', 'sub dir/a b.txt');
      assert.equal(scan(dir, {}, { staged: true }).code, 0);
    });

    it('staged mode fails closed outside a git work tree', (t) => {
      assert.equal(scan(tmpDir(t), {}, { staged: true }).code, 2);
    });

    it('does not follow a symlink out of the repository', { skip: process.platform === 'win32' }, (t) => {
      const outside = write(tmpDir(t), 'secret.txt', `${SECRETS['stripe live secret key']}\n`);
      const dir = tmpDir(t);
      fs.symlinkSync(outside, `${dir}/link`);
      assert.equal(scan(dir).code, 0);
      fs.symlinkSync(SECRETS['unix home path'] + '/x', `${dir}/leaky-link`);
      assert.equal(scan(dir).code, 1, 'the link target itself is committed content');
    });

    it('refuses to pass when it did not scan anything', (t) => {
      const { dir } = gitRepo(t);
      write(dir, 'a.txt', `${SECRETS['slack bot token']}\n`);
      write(dir, '.sanitizeignore', '*\n');
      assert.equal(scan(dir).code, 2);
      write(dir, '.sanitizeignore', 'nothing\n');
      write(dir, '.gitignore', 'dist/\n');
      write(dir, 'dist/bundle.js', `${SECRETS['slack bot token']}\n`);
      assert.equal(scan(`${dir}/dist`).code, 2);
      assert.equal(scan(tmpDir(t)).code, 0, 'an empty directory has nothing to miss');
    });

    it('says how many files the ignore list skipped', (t) => {
      const dir = tmpDir(t);
      write(dir, 'a.txt', 'fine\n');
      write(dir, 'b.log', 'fine\n');
      write(dir, '.sanitizeignore', '*.log\n');
      assert.match(scan(dir).out, /\b1 file\(s\) skipped by \.sanitizeignore/);
    });

    it('rejects patterns the two regex dialects read differently', (t) => {
      const dir = tmpDir(t);
      write(dir, 'a.txt', 'ACME-123456\n');
      for (const pattern of ['ACME-\\d{6}', 'ACME-[[:digit:]]{6}']) {
        write(dir, '.sanitize-patterns', `${pattern}\n`);
        assert.equal(scan(dir).code, 2, pattern);
      }
    });

    it('accepts a literal backslash before a d', (t) => {
      const dir = tmpDir(t);
      write(dir, 'a.txt', 'fine\n');
      write(dir, '.sanitize-patterns', 'ACME\\\\deploy\nD:\\\\Documents\\\\acme\n\\\\data\\\\acme\n');
      const { code, out } = scan(dir);
      assert.equal(code, 0, out);
      write(dir, 'b.txt', 'run as ACME\\deploy now\n');
      assert.equal(scan(dir).code, 1);
    });

    it('ignores blank and indented comment lines in the pattern file', (t) => {
      const dir = tmpDir(t);
      write(dir, 'a.txt', 'three   spaces and a # mark\n');
      write(dir, '.sanitize-patterns', '   \n  # a comment\n\t\n');
      const { code, out } = scan(dir);
      assert.equal(code, 0, out);
    });

    it('does not print a private pattern that fails to compile', (t) => {
      const dir = tmpDir(t);
      write(dir, 'a.txt', 'fine\n');
      const { code, out } = scan(dir, { SANITIZE_EXTRA_PATTERNS: 'secretclientname(' });
      assert.equal(code, 2);
      assert.doesNotMatch(out, /secretclientname/);
    });

    it('scans the directory it was started in when the path has brackets', (t) => {
      const { dir, git } = gitRepo(t);
      const odd = `${dir}/app/[slug]`;
      write(odd, 'page.txt', `${SECRETS['slack bot token']}\n`);
      for (const options of [{}, { staged: true }]) {
        git('add', '-A');
        const { code, out } = scan('.', {}, { ...options, cwd: odd });
        assert.equal(code, 1, out);
        assert.match(out, /page\.txt:1\b/);
      }
    });

    it('rejects a root that does not exist', (t) => {
      const dir = tmpDir(t);
      fs.rmSync(dir, { recursive: true });
      assert.notEqual(scan(dir).code, 0);
    });
  });
}
