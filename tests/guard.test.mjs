// The destructive-command guard, driven as a real hook process would be.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { repo, run } from './helpers.mjs';

const GUARD = repo('hooks/agentic/scripts/pre-tool-safety.js');

function decide(command) {
  const { stdout, code } = run(process.execPath, [GUARD], {
    input: JSON.stringify({ tool_input: { command } }),
  });
  assert.equal(code, 0);
  return JSON.parse(stdout).decision === 'allow' ? 'allow' : 'ask';
}

export const ASK = [
  // git history and working tree
  'git push origin +main',
  'git push origin +HEAD:main',
  'git push --force origin main',
  'git push -f',
  'git push -uf origin feature',
  'git -C repo push --force',
  'git -c core.editor=true push --mirror',
  'git push origin --delete release',
  'git push origin :release',
  'git push --force-with-lease origin main',
  'git push --force-with-lease origin HEAD:refs/heads/master',
  'git push --force-with-lease --force origin feat/x',
  'git reset --hard HEAD~3',
  'git -C sub reset --hard',
  'git clean -fdx',
  'git clean -d --force',
  'git checkout -- .',
  'git checkout .',
  'git checkout HEAD -- .',
  'git checkout -f main',
  'git restore .',
  'git restore --staged --worktree .',
  'git switch --discard-changes main',
  'git stash clear',
  'git stash drop stash@{0}',
  'git branch -D feature',
  'git reflog expire --expire=now --all',
  // recursive delete of root, home, cwd, parents, globs
  'rm -fr /',
  'rm -rf /*',
  'rm -rf ~',
  'rm -rf ~/',
  'rm -rf $HOME',
  'rm -rf "${HOME}"/*',
  'rm -r -f .',
  'rm -rf ./',
  'rm -rf ./*',
  'rm -rf ..',
  'rm -rf ../../',
  'rm -rf *',
  'rm --recursive --force /',
  'rm -R .git',
  'rm -rf /usr',
  'rm -rf /home/someone',
  'rm -rf "$BUILD_DIR/"*',
  'rm -rf $UNSET/',
  'sudo rm -rf /',
  'sudo -u root rm -rf /etc',
  'env FOO=1 rm -rf ~',
  '/bin/rm -rf /',
  'cd /tmp && rm -rf /',
  'true; rm -rf .',
  'echo ok | xargs rm -rf /',
  'bash -c "rm -rf /"',
  "sh -lc 'git push -f'",
  'eval "git reset --hard"',
  'echo $(rm -rf ~)',
  'find . -delete',
  'find / -type f -exec rm -rf {} +',
  // Windows shells
  'Remove-Item -Recurse -Force C:\\',
  'Remove-Item -Force -Recurse "C:\\Windows"',
  'ri -r -fo .',
  'Remove-Item -Path $env:USERPROFILE -Recurse',
  'rmdir /s /q C:\\',
  'rd /s .',
  'del /s /q *',
  'powershell -Command "Remove-Item -Recurse -Force C:\\"',
  'cmd /c rmdir /s /q C:\\',
  // data stores and infrastructure
  'psql -c "DROP TABLE users"',
  'echo "drop database prod;" | mysql',
  'psql -c "TRUNCATE orders"',
  'npx prisma migrate reset --force',
  'npx prisma db push --force-reset',
  'docker compose down -v',
  'docker system prune -a --volumes',
  'terraform destroy -auto-approve',
  'kubectl delete namespace prod',
  'dd if=/dev/zero of=/dev/sda',
  'mkfs.ext4 /dev/sda1',
];

export const ALLOW = [
  'git status',
  'git push',
  'git push origin main',
  'git push -u origin feat/x',
  'git push --force-with-lease origin feat/x',
  'git push --force-with-lease=feat/x origin feat/x',
  'git push --follow-tags',
  'git push --dry-run --force',
  'git reset --soft HEAD~1',
  'git reset HEAD file.txt',
  'git clean -n',
  'git clean -ndx',
  'git checkout -b feature',
  'git checkout -- src/app.js',
  'git checkout main',
  'git restore --staged .',
  'git restore src/app.js',
  'git branch -d merged',
  'git stash push -u',
  'git commit -m "never run git push --force here"',
  'git log --grep "DROP TABLE"',
  'rm file.txt',
  'rm -f build.log',
  'rm -rf node_modules',
  'rm -rf ./dist',
  'rm -rf build/ coverage/',
  'rm -rf /tmp/pb-build-123',
  'rm -rf "$TMPDIR/pb"',
  'grep -r "rm -rf /" docs',
  "echo 'rm -rf /'",
  'find . -name "*.pyc" -delete',
  'find build -delete',
  'Remove-Item -Recurse -Force .\\node_modules',
  'Remove-Item .\\file.txt',
  'rmdir /s /q build',
  'npm run drop-table-docs',
  'docker compose down',
  'kubectl delete pod web-1',
  'terraform plan',
  'dd if=a of=b',
  'ls -la',
  '',
];

describe('pre-tool safety guard', () => {
  for (const command of ASK) {
    it(`asks: ${command}`, () => assert.equal(decide(command), 'ask'));
  }
  for (const command of ALLOW) {
    it(`allows: ${JSON.stringify(command)}`, () => assert.equal(decide(command), 'allow'));
  }

  it('asks when the payload cannot be parsed (fails closed)', () => {
    for (const input of ['not json', '']) {
      const { stdout } = run(process.execPath, [GUARD], { input });
      assert.notEqual(JSON.parse(stdout).decision, 'allow', JSON.stringify(input));
    }
  });
});
