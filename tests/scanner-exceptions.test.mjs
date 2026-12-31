// Lines the secret-assignment rules must let through, and their look-alikes that
// they must not. Both scanners run every case.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BENIGN, CODE_LOOKUPS, KEYWORD_SECRET_VALUE, SECRETS, SHELL_DIRECTORY_VARS, tmpDir, write,
} from './helpers.mjs';
import { SCANNERS } from './scanners.mjs';

for (const [name, scan] of Object.entries(SCANNERS)) {
  describe(`sanitize-scan.${name} exceptions`, () => {
    it('accepts shell directory variables, but no other PWD assignment', (t) => {
      const dir = tmpDir(t);
      write(dir, 'ok.sh', `${SHELL_DIRECTORY_VARS.join('\n')}\n`);
      const ok = scan(dir);
      assert.equal(ok.code, 0, ok.out);

      const value = KEYWORD_SECRET_VALUE;
      const bad = [
        `OLD${'PWD'}=${value}`,
        `${'PWD'}=${value}`,
        `${'PWD'}=/${value}`,
        `export OLD${'PWD'}=/srv/${value}+x=`,
        `DB_${'PWD'}=/srv/app/releases`,
        `MYSQL_${'PWD'}=/srv/app/releases`,
        `old${'pwd'}=/srv/app/releases`,
        `${'PWD'}=/Zk3/9qLmTt8`,
        `Server=db;Uid=app;${'PWD'}=/Zk3/9qLmTt8;`,
      ];
      write(dir, 'bad.sh', `${bad.join('\n')}\n`);
      const { code, out } = scan(dir);
      assert.equal(code, 1, out);
      bad.forEach((line, i) => assert.match(out, new RegExp(`bad\\.sh:${i + 1}: secret-assignment`), line));
      assert.doesNotMatch(out, /ok\.sh/);
    });

    it('accepts a lookup passed by keyword in code, but not a value', (t) => {
      const dir = tmpDir(t);
      write(dir, 'ok.py', `client(\n${CODE_LOOKUPS.join('\n')}\n)\n`);
      const ok = scan(dir);
      assert.equal(ok.code, 0, ok.out);

      const value = KEYWORD_SECRET_VALUE;
      const key = `API_${'KEY'}`;
      const bad = [
        `${key}=${value}`,
        `${key}=${value},`,
        `${key}=${value})`,
        `    ${key}=aB3dE.gH9jK.mN5pQ,`,
        `${key}=prod.${value}`,
        `${key}=MyHardcodedPassword,`,
        `${key}=hunter2_secret_99,`,
        `${key}=correct_horse_token`,
        `${key}=config.get("${value}"),`,
        `${key}=decode("my_api_key"),`,
        `${key}=settings.api_key+${value}`,
        `${key}=settings.api_key, ${value}`,
        // Lookup shapes in mixed case: passwords far more often than identifiers.
        `${key}=Summer_Password,`,
        `${key}=Xk9q2.vT7secret4`,
        `${key}=SuperSecretKey99()`,
        `${key}=config.get("Hunter2SecretValue")`,
      ];
      write(dir, 'bad.py', `env = """\n${bad.join('\n')}\n"""\n`);
      const { code, out } = scan(dir);
      assert.equal(code, 1, out);
      bad.forEach((line, i) => assert.match(out, new RegExp(`bad\\.py:${i + 2}: secret-assignment`), line));
      assert.doesNotMatch(out, /ok\.py/);
      assert.doesNotMatch(out, new RegExp(value));
    });

    it('keeps flagging the same lookup text outside source code', (t) => {
      const dir = tmpDir(t);
      const line = `API_${'KEY'}=settings.api_key`;
      for (const file of ['app.txt', 'app.yml', 'run.sh']) write(dir, file, `${line}\n`);
      const { code, out } = scan(dir);
      assert.equal(code, 1, out);
      for (const file of ['app.txt', 'app.yml', 'run.sh']) assert.match(out, new RegExp(`${file}:1:`));
    });

    it('still checks a lookup line against every other rule', (t) => {
      const dir = tmpDir(t);
      write(dir, 'a.py', `API_${'KEY'}=settings.api_key,  # ${SECRETS['stripe live secret key']}\n`);
      const { code, out } = scan(dir);
      assert.equal(code, 1, out);
      assert.match(out, /a\.py:1: stripe-key/);
    });

    it('applies the exceptions to CRLF files', (t) => {
      const dir = tmpDir(t);
      write(dir, 'ok.sh', `${SHELL_DIRECTORY_VARS.join('\r\n')}\r\n`);
      write(dir, 'ok.py', `client(\r\n${CODE_LOOKUPS.join('\r\n')}\r\n)\r\n`);
      write(dir, 'ok.txt', `${BENIGN.join('\r\n')}\r\n`);
      const { code, out } = scan(dir);
      assert.equal(code, 0, out);
    });
  });
}
