/**
 * File and disk destruction: rm, Remove-Item, rmdir, del, find, dd, mkfs.
 * Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0)
 */
'use strict';

const { broadKind, isAnchored, joinBase } = require('./paths.js');

const RECURSIVE_DELETE = 'Recursive deletion of a root, home, current or parent directory.';
const DISK = 'This writes directly to a disk or filesystem.';
const FIND_OTHER_FILTERS = /^-(newer|mtime|mmin|size|empty|user|perm)$/;
const DEVICE = /^\/dev\/(?!null$|zero$|stdout$|stderr$|tty)/;

// A short rm cluster, or an abbreviation of PowerShell's -Recurse. `-Force` is neither.
const RECURSE_FLAG = /^(--recursive|-[dfiPrvx]*r[dfiPrvx]*|-r(e(c(u(r(se?)?)?)?)?)?(:\$true)?)$/i;
/** PowerShell's current pipeline object. */
const PIPELINE_ITEM = /^\$(_|\{_\}|PSItem)(\.\w+)?$/i;

const ENUMERATORS = new Set(['get-childitem', 'gci', 'ls', 'dir']);

function isRecursiveUpstream(pipedFrom) {
  if (!pipedFrom?.words?.length) return false;
  const name = pipedFrom.words[0].replace(/\\/g, '/').split('/').pop()
    .toLowerCase().replace(/\.(exe|cmd|bat)$/, '');
  return ENUMERATORS.has(name) && pipedFrom.words.slice(1).some((arg) => RECURSE_FLAG.test(arg));
}

function isBroadTarget(target, cwd) {
  if (broadKind(target)) return true;
  return Boolean(cwd && !isAnchored(target) && broadKind(joinBase(cwd, target)));
}

/** rm and Remove-Item, in both POSIX and PowerShell spellings. */
function removeRule(args, { stdinTargets, placeholder, piped, pipedFrom, cwd }) {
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
  const upstreamRecursive = targets.length === 0 && piped && isRecursiveUpstream(pipedFrom);
  if (!recursive && !upstreamRecursive) return null;
  const fromInput = (target) => PIPELINE_ITEM.test(target) ||
    Boolean(placeholder && target.replace(/^\.[\\/]/, '').startsWith(placeholder));
  if ((targets.length === 0 && (stdinTargets || piped)) || targets.some(fromInput)) {
    return 'Recursive deletion of paths read from standard input.';
  }
  return targets.some((target) => isBroadTarget(target, cwd)) ? RECURSIVE_DELETE : null;
}

/** cmd.exe rd, rmdir, del and erase, which take /s for recursion. */
function cmdRemoveRule(args, context) {
  const isSwitch = (arg) => /^\/[a-z](:.*)?$/i.test(arg);
  // cmd accepts switches run together, as in `/s/q`.
  const separate = args.flatMap((arg) =>
    /^(\/[a-z](:[^/]*)?){2,}$/i.test(arg) ? arg.match(/\/[a-z](:[^/]*)?/gi) : [arg]);
  if (separate.some((arg) => /^\/s$/i.test(arg))) {
    return separate.filter((arg) => !isSwitch(arg)).some((t) => isBroadTarget(t, context.cwd))
      ? RECURSIVE_DELETE
      : null;
  }
  // The same names are PowerShell aliases for Remove-Item.
  return removeRule(args, context);
}

const MATCH_ALL_GLOB = /^[?*]*\*[?*]*$/;
const MATCH_ALL_PATH = /^(?:\.\/)?(?:\*\.\*|[?*/]*\*[?*/]*)$/;

function hasRealFindFilter(args) {
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (FIND_OTHER_FILTERS.test(arg)) return true;
    const val = args[i + 1] ?? '';
    if (!val) continue;
    if (/^-i?name$/.test(arg) && !MATCH_ALL_GLOB.test(val) && val !== '*.*') return true;
    if (/^-i?(path|wholename)$/.test(arg) && !MATCH_ALL_PATH.test(val)) return true;
    if (/^-i?regex$/.test(arg) && !/^\^?\.[*+]\$?$/.test(val)) return true;
  }
  return false;
}

function findRule(args) {
  const deletes = args.includes('-delete') ||
    args.some((arg, i) => /^-(exec|execdir|ok)$/.test(arg) && /(^|\/)rm$/.test(args[i + 1] ?? ''));
  if (!deletes) return null;
  const firstExpression = args.findIndex((arg) => /^[-(!]/.test(arg));
  const starts = args.slice(0, firstExpression === -1 ? args.length : firstExpression);
  const kinds = (starts.length ? starts : ['.']).map(broadKind);
  return kinds.includes('root') || (kinds.includes('local') && !hasRealFindFilter(args))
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
