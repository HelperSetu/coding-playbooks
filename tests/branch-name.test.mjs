// The sh hook and the Node helper must accept and reject the same names.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SH, gitRepo, posix, repo, run, write } from './helpers.mjs';

const VALIDATORS = {
  sh: [SH, [posix(repo('hooks/git/branch-name'))]],
  node: [process.execPath, [repo('hooks/git/check-branch-name.mjs')]],
};

const CASES = {
  main: true,
  develop: true,
  'feat/add-thing': true,
  'fix/v1.2_patch': true,
  'docs/a': true,
  'feature/area/sub-item': true,
  wip: false,
  'feat/Bad-Case': false,
  'feat/-leading': false,
  'feat/trailing-': false,
  'topic/thing': false,
};

describe('branch name validators', () => {
  for (const [name, [cmd, args]] of Object.entries(VALIDATORS)) {
    it(`${name} applies the naming convention`, (t) => {
      const { dir, git } = gitRepo(t);
      write(dir, 'a', 'a');
      git('add', 'a');
      git('commit', '-q', '-m', 'chore: init');
      for (const [branch, allowed] of Object.entries(CASES)) {
        git('checkout', '-q', '-B', branch);
        const res = run(cmd, args, { cwd: dir });
        assert.equal(res.code === 0, allowed, `${branch}: ${res.out}`);
      }
      git('checkout', '-q', '--detach');
      assert.equal(run(cmd, args, { cwd: dir }).code, 0, 'detached HEAD is skipped');
    });
  }
});
