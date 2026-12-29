/**
 * Decides whether a recursive delete target is broad enough to ask about.
 * Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0)
 */
'use strict';

const GLOB_ONLY = /^(\*{1,2}|\.\*|\*\.\*|\{\*,\.\*\})$/;
const VARIABLE = /^(?:\$\{(\w+)[^}]*\}|\$env:(\w+)|\$(\w+)|%(\w+)%|\$\((pwd)\)|`(pwd)`)(.*)$/i;
const HOME_VARS = new Set(['home', 'userprofile', 'homepath']);
const CWD_VARS = new Set(['pwd']);
const ROOT_VARS = new Set(['systemdrive', 'systemroot', 'windir', 'programfiles']);
const TEMP_VARS = new Set(['tmpdir', 'temp', 'tmp', 'runner_temp']);

const segmentsOf = (path) => path.split('/').filter((part) => part !== '' && part !== '.');

function trimGlobs(segments) {
  const out = [...segments];
  while (out.length && GLOB_ONLY.test(out[out.length - 1])) out.pop();
  return out;
}

/** `~` and `$HOME`: the home itself, or a direct child of it. */
const broadUnderHome = (rest) => trimGlobs(segmentsOf(rest)).length <= 1;

const SYSTEM_ROOTS = new Set(['home', 'users', 'var', 'etc', 'boot', 'usr', 'opt', 'srv']);

function isBroadAbsolute(segments) {
  const parts = trimGlobs(segments);
  if (parts.length <= 1) return true;
  if (parts.length === 2 && SYSTEM_ROOTS.has(parts[0].toLowerCase())) return true;
  return parts[0].toLowerCase() === 'var' && parts[1].toLowerCase() === 'lib';
}

function isBroadRelative(path) {
  const stack = [];
  let escaped = false;
  for (const part of segmentsOf(path)) {
    if (part !== '..') stack.push(part);
    else if (stack.length) stack.pop();
    else escaped = true;
  }
  const parts = trimGlobs(stack);
  if (parts.length === 0) return true;
  if (parts[parts.length - 1] === '.git') return true;
  // `../..` is covered above; `../sibling` names one specific directory.
  return escaped && parts.every((part) => GLOB_ONLY.test(part));
}

/** Returns 'root' for paths outside the project, 'local' for the project itself. */
function broadKind(target) {
  const path = target.replace(/\\/g, '/').replace(/\/{2,}/g, '/');
  if (path === '') return null;

  const variable = VARIABLE.exec(path);
  if (variable) {
    const name = variable.slice(1, 7).find(Boolean).toLowerCase();
    const rest = variable[7];
    if (TEMP_VARS.has(name)) return trimGlobs(segmentsOf(rest)).length ? null : 'root';
    if (HOME_VARS.has(name)) return broadUnderHome(rest) ? 'root' : null;
    if (CWD_VARS.has(name)) return isBroadRelative(rest.replace(/^\//, '')) ? 'local' : null;
    if (ROOT_VARS.has(name)) return trimGlobs(segmentsOf(rest)).length <= 1 ? 'root' : null;
    // An unset variable followed by a slash expands to the filesystem root.
    return rest.startsWith('/') && trimGlobs(segmentsOf(rest)).length === 0 ? 'root' : null;
  }

  if (path.startsWith('~')) {
    return broadUnderHome(path.replace(/^~[^/]*/, '')) ? 'root' : null;
  }

  const drive = /^(?:[A-Za-z]:|\/mnt\/[a-z](?=\/|$)|\/[a-z](?=\/|$))(.*)$/.exec(path);
  if (drive) return isBroadAbsolute(segmentsOf(drive[1])) ? 'root' : null;

  if (path.startsWith('/')) {
    const parts = segmentsOf(path);
    if (parts[0] === 'tmp' && trimGlobs(parts).length >= 2) return null;
    return isBroadAbsolute(parts) ? 'root' : null;
  }

  return isBroadRelative(path) ? 'local' : null;
}

const ANCHORED = /^(?:~|\/|[A-Za-z]:|\$\{?\w+|\$env:\w+|%\w+%)/i;

const isAnchored = (target) => ANCHORED.test(target.replace(/\\/g, '/'));

const joinBase = (base, rel) => `${base.replace(/[\\/]+$/, '')}/${rel.replace(/^[\\/]+/, '')}`;

module.exports = { broadKind, isAnchored, joinBase };
