/**
 * File and disk destruction: rm, Remove-Item, rmdir, del, find, dd, mkfs.
 * Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0) — Star if useful.
 */
'use strict';

const { broadKind } = require('./paths.js');

const RECURSIVE_DELETE = 'Recursive deletion of a root, home, current or parent directory.';
const DISK = 'This writes directly to a disk or filesystem.';
const FIND_FILTERS = /^-(i?name|i?path|i?regex|i?wholename|newer|mtime|mmin|size|empty|user|perm)$/;
const DEVICE = /^\/dev\/(?!null$|zero$|stdout$|stderr$|tty)/;

// A short rm cluster, or an abbreviation of PowerShell's -Recurse. `-Force` is neither.
const RECURSE_FLAG = /^(--recursive|-[dfiPrvx]*r[dfiPrvx]*|-r(e(c(u(r(se?)?)?)?)?)?(:\$true)?)$/i;
/** PowerShell's current pipeline object. */
const PIPELINE_ITEM = /^\$(_|\{_\}|PSItem)(\.\w+)?$/i;

/** rm and Remove-Item, in both POSIX and PowerShell spellings. */
function removeRule(args, { stdinTargets, placeholder, piped }) {
  let recursive = false;
  let literal = false;
  const targets = [];
  for (const arg of args) {
    if (!literal && arg === '--') literal = true;
    else if (!literal && arg === '--no-preserve-root') return RECURSIVE_DELETE;
    else if (!literal && arg.startsWith('-') && arg.length > 1) {
      recursive ||= RECURSE_FLAG.test(arg);
    } else {
      targets.push(...arg.split(',').filter(Boolean));
    }
  }
  if (!recursive) return null;
  const fromInput = (target) => PIPELINE_ITEM.test(target) ||
    Boolean(placeholder && target.replace(/^\.[\\/]/, '').startsWith(placeholder));
  if ((targets.length === 0 && (stdinTargets || piped)) || targets.some(fromInput)) {
    return 'Recursive deletion of paths read from standard input.';
  }
  return targets.some(broadKind) ? RECURSIVE_DELETE : null;
}

/** cmd.exe rd, rmdir, del and erase, which take /s for recursion. */
function cmdRemoveRule(args, context) {
  const isSwitch = (arg) => /^\/[a-z](:.*)?$/i.test(arg);
  // cmd accepts switches run together, as in `/s/q`.
  const separate = args.flatMap((arg) =>
    /^(\/[a-z](:[^/]*)?){2,}$/i.test(arg) ? arg.match(/\/[a-z](:[^/]*)?/gi) : [arg]);
  if (separate.some((arg) => /^\/s$/i.test(arg))) {
    return separate.filter((arg) => !isSwitch(arg)).some(broadKind) ? RECURSIVE_DELETE : null;
  }
  // The same names are PowerShell aliases for Remove-Item.
  return removeRule(args, context);
}

function findRule(args) {
  const deletes = args.includes('-delete') ||
    args.some((arg, i) => /^-(exec|execdir|ok)$/.test(arg) && /(^|\/)rm$/.test(args[i + 1] ?? ''));
  if (!deletes) return null;
  const firstExpression = args.findIndex((arg) => /^[-(!]/.test(arg));
  const starts = args.slice(0, firstExpression === -1 ? args.length : firstExpression);
  const kinds = (starts.length ? starts : ['.']).map(broadKind);
  const filtered = args.some((arg) => FIND_FILTERS.test(arg));
  return kinds.includes('root') || (kinds.includes('local') && !filtered)
    ? 'find would delete everything under a broad starting directory.'
    : null;
}

const FS_RULES = {
  rm: removeRule,
  'remove-item': removeRule,
  ri: removeRule,
  rd: cmdRemoveRule,
  rmdir: cmdRemoveRule,
  del: cmdRemoveRule,
  erase: cmdRemoveRule,
  find: findRule,
  dd: (args) => (args.some((arg) => arg.startsWith('of=') && DEVICE.test(arg.slice(3))) ? DISK : null),
  wipefs: () => DISK,
  'format-volume': () => DISK,
  'clear-disk': () => DISK,
  format: (args) => (args.some((arg) => /^[A-Za-z]:\\?$/.test(arg)) ? DISK : null),
  shred: (args) => (args.some((arg) => DEVICE.test(arg)) ? DISK : null),
};

function fsRule(program, args, context) {
  if (program.startsWith('mkfs')) return DISK;
  return FS_RULES[program]?.(args, context) ?? null;
}

module.exports = { fsRule, DEVICE, DISK };
