/**
 * Git subcommands that can discard work or rewrite a remote.
 * Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0)
 */
'use strict';

const GLOBAL_WITH_VALUE = new Set([
  '-C', '-c', '--git-dir', '--work-tree', '--namespace', '--exec-path', '--config-env',
]);
const PUSH_WITH_VALUE = new Set(['-o', '--push-option', '--repo', '--receive-pack', '--exec']);
const BROAD_PATHSPEC = new Set(['.', './', ':/', '*', './*', '..', '../', ':/*']);
const PROTECTED_BRANCH = /^(refs\/heads\/)?(main|master)$/;

const short = (args, letter) =>
  args.some((arg) => /^-[A-Za-z0-9]+$/.test(arg) && arg.includes(letter));
const long = (args, ...names) =>
  args.some((arg) => names.some((name) => arg === name || arg.startsWith(`${name}=`)));

function refspecs(args) {
  const out = [];
  for (let i = 0; i < args.length; i += 1) {
    if (PUSH_WITH_VALUE.has(args[i])) i += 1;
    else if (!args[i].startsWith('-')) out.push(args[i]);
  }
  return out;
}

function push(args) {
  if (long(args, '--dry-run') || short(args, 'n')) return null;
  const specs = refspecs(args);
  if (long(args, '--force', '--mirror') || short(args, 'f') || specs.some((s) => s.startsWith('+'))) {
    return 'Forced git push can overwrite remote history.';
  }
  if (long(args, '--delete', '--prune') || short(args, 'd') || specs.some((s) => /^:./.test(s))) {
    return 'This git push deletes remote refs.';
  }
  // A lease refuses to overwrite commits you have not seen, so it is only
  // questioned when it rewrites a shared branch.
  if (long(args, '--force-with-lease') &&
      specs.some((s) => PROTECTED_BRANCH.test(s.split(':').pop()))) {
    return 'Force-with-lease push that rewrites main or master.';
  }
  return null;
}

const broadPath = (args) => args.some((arg) => BROAD_PATHSPEC.has(arg));

const CHECKOUT_WITH_VALUE = new Set([
  '-b', '-B', '--orphan', '--conflict', '--pathspec-from-file', '-U', '--unified',
  '--inter-hunk-context',
]);
const RESTORE_WITH_VALUE = new Set(['-s', '--source', '--conflict', '--pathspec-from-file']);

function checkout(args) {
  if (long(args, '--force', '--patch') || short(args, 'f') || short(args, 'p') ||
      broadPath(args) || args.includes('--')) {
    return 'This git checkout overwrites uncommitted changes.';
  }
  if (short(args, 'B')) return 'This git checkout resets an existing branch.';
  if (long(args, '--orphan') || short(args, 'b')) return null;
  const positionals = [];
  for (let i = 0; i < args.length; i += 1) {
    if (CHECKOUT_WITH_VALUE.has(args[i])) i += 1;
    else if (!args[i].startsWith('-')) positionals.push(args[i]);
  }
  return positionals.length >= 2 || positionals.some((p) => p.endsWith('/'))
    ? 'This git checkout overwrites uncommitted changes.'
    : null;
}

function restore(args) {
  const indexOnly =
    (long(args, '--staged') || short(args, 'S')) && !(long(args, '--worktree') || short(args, 'W'));
  if (indexOnly) return null;
  if (long(args, '--patch') || short(args, 'p')) {
    return 'This git restore overwrites uncommitted changes.';
  }
  const dd = args.indexOf('--');
  if (dd !== -1 && dd < args.length - 1) return 'This git restore overwrites uncommitted changes.';
  const paths = [];
  for (let i = 0; i < args.length; i += 1) {
    if (RESTORE_WITH_VALUE.has(args[i])) i += 1;
    else if (!args[i].startsWith('-')) paths.push(args[i]);
  }
  return paths.length > 0 ? 'This git restore overwrites uncommitted changes.' : null;
}

const SUBCOMMANDS = {
  push,
  reset: (args) =>
    long(args, '--hard') ? 'Hard git reset discards uncommitted changes.' : null,
  clean: (args) =>
    (long(args, '--force') || short(args, 'f')) && !(long(args, '--dry-run') || short(args, 'n'))
      ? 'Forced git clean permanently deletes untracked files.'
      : null,
  checkout,
  switch: (args) =>
    long(args, '--force', '--discard-changes', '--force-create') ||
    short(args, 'f') || short(args, 'C')
      ? 'This git switch discards uncommitted changes.'
      : null,
  restore,
  stash: (args) =>
    args[0] === 'drop' || args[0] === 'clear' ? 'This permanently deletes stashed work.' : null,
  branch: (args) =>
    short(args, 'D') || ((long(args, '--delete') || short(args, 'd')) &&
      (long(args, '--force') || short(args, 'f')))
      ? 'Force-deleting a branch can lose unmerged commits.'
      : null,
  reflog: (args) =>
    args[0] === 'expire' || args[0] === 'delete'
      ? 'Removing reflog entries makes lost commits unrecoverable.'
      : null,
  gc: (args) =>
    args.includes('--prune=now') ? 'Pruning now deletes unreachable commits.' : null,
  'update-ref': (args) => (args.includes('-d') ? 'This deletes a git ref.' : null),
  'filter-branch': () => 'This rewrites repository history.',
  'filter-repo': () => 'This rewrites repository history.',
  rm: (args) =>
    short(args, 'r') && broadPath(args) && !long(args, '--cached', '--dry-run')
      ? 'This git rm deletes the whole tree.'
      : null,
  worktree: (args) =>
    args[0] === 'remove' && (long(args, '--force') || short(args, 'f'))
      ? 'Forced worktree removal discards its uncommitted changes.'
      : null,
};

function gitRule(args) {
  let i = 0;
  while (i < args.length && args[i].startsWith('-')) {
    i += GLOBAL_WITH_VALUE.has(args[i]) ? 2 : 1;
  }
  const [subcommand, ...rest] = args.slice(i);
  return SUBCOMMANDS[subcommand]?.(rest) ?? null;
}

module.exports = { gitRule };
