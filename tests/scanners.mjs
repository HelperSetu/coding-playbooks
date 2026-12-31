// How the tests start each scanner; both take the same directory and options.
import { SH, posix, powershell, psArgs, repo, run } from './helpers.mjs';

export const SCANNERS = {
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
