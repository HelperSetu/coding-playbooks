/**
 * Walks every simple command in a command line, unwraps launchers such as
 * sudo or `bash -c`, and applies the rules.
 * Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0) — Star if useful.
 */
'use strict';

const { parse, MAX_DEPTH } = require('./shell-words.js');
const { gitRule } = require('./git-rules.js');
const { fsRule, DEVICE, DISK } = require('./fs-rules.js');
const { dataRule } = require('./data-rules.js');

const KEYWORDS = new Set(['{', '}', '!', 'if', 'then', 'else', 'elif', 'while', 'until', 'do', 'time']);
const ASSIGNMENT = /^[A-Za-z_]\w*\+?=/;
const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'ash', 'fish']);
/** Launcher name -> options that consume the following word. */
const WRAPPERS = {
  sudo: ['-u', '-g', '-h', '-p', '-C', '-D', '-r', '-t', '-U', '--user', '--group'],
  doas: ['-u', '-C'],
  env: ['-u', '--unset', '-C', '--chdir'],
  nice: ['-n'],
  ionice: ['-c', '-n'],
  timeout: ['-s', '-k', '--signal', '--kill-after'],
  stdbuf: ['-i', '-o', '-e'],
  xargs: ['-I', '-n', '-P', '-L', '-d', '-E', '-s', '-a'],
  nohup: [],
  command: [],
  builtin: [],
  exec: [],
  setsid: [],
};

const programName = (word) =>
  word.replace(/\\/g, '/').split('/').pop().toLowerCase().replace(/\.(exe|cmd|bat)$/, '');

/** Strips keywords, assignments and launchers from the front of a command. */
function unwrap(words) {
  let rest = words;
  let stdinTargets = false;
  for (;;) {
    while (rest.length && (KEYWORDS.has(rest[0]) || ASSIGNMENT.test(rest[0]))) rest = rest.slice(1);
    if (!rest.length) return { program: '', args: [], stdinTargets };
    // `\rm` and `C:\tools\git.exe` must still be recognised.
    const program = programName(rest[0].replace(/^\\(?=\w+$)/, ''));
    if (!Object.hasOwn(WRAPPERS, program)) return { program, args: rest.slice(1), stdinTargets };
    stdinTargets ||= program === 'xargs';
    let i = 1;
    while (i < rest.length && (rest[i].startsWith('-') || ASSIGNMENT.test(rest[i]))) {
      i += WRAPPERS[program].includes(rest[i]) ? 2 : 1;
    }
    if (program === 'timeout') i += 1; // the duration
    rest = rest.slice(i);
  }
}

/** A command line passed as an argument, plus whether it is for a Windows shell. */
function embedded(program, args, command) {
  if (SHELLS.has(program)) {
    const at = args.findIndex((arg) => /^-[A-Za-z]*c$/.test(arg));
    if (at !== -1) return { text: args[at + 1] ?? '' };
    return command.heredoc ? { text: command.heredoc } : null;
  }
  if (program === 'eval') return { text: args.join(' ') };
  if (program === 'iex' || program === 'invoke-expression') {
    return { text: args.join(' '), windows: true };
  }
  if (program === 'cmd') {
    const at = args.findIndex((arg) => /^\/\/?[ck]$/i.test(arg));
    return at === -1 ? null : { text: args.slice(at + 1).join(' '), windows: true };
  }
  if (program === 'powershell' || program === 'pwsh') {
    const at = args.findIndex((arg) => /^-c(o(m(m(a(n(d)?)?)?)?)?)?$/i.test(arg));
    return at === -1 ? null : { text: args.slice(at + 1).join(' '), windows: true };
  }
  return null;
}

function check(command, windows, depth) {
  if (command.redirects.some((target) => DEVICE.test(target) && /\/(sd|nvme|hd|disk)/.test(target))) {
    return DISK;
  }
  const { program, args, stdinTargets } = unwrap(command.words);
  if (!program) return null;
  if ((program === 'powershell' || program === 'pwsh') &&
      args.some((arg) => /^-e(nc(odedcommand)?)?$/i.test(arg))) {
    return 'Encoded PowerShell command cannot be inspected.';
  }
  const inner = embedded(program, args, command);
  if (inner && depth < MAX_DEPTH) {
    return scan(inner.text, inner.windows ?? windows, depth + 1);
  }
  return (
    (program === 'git' ? gitRule(args) : null) ??
    fsRule(program, args, { stdinTargets }) ??
    dataRule(program, args, command)
  );
}

function scan(text, windows, depth) {
  for (const command of parse(text, { windows })) {
    const reason = check(command, windows, depth);
    if (reason) return reason;
  }
  return null;
}

/**
 * Returns why a command should be confirmed, or null. Both quoting dialects are
 * tried because the same hook serves POSIX shells and PowerShell.
 */
function evaluate(commandLine) {
  return scan(commandLine, false, 0) ?? (/[\\`]/.test(commandLine) ? scan(commandLine, true, 0) : null);
}

module.exports = { evaluate };
