/**
 * Walks every simple command in a command line, unwraps launchers such as
 * sudo or `bash -c`, and applies the rules.
 * Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0)
 */
'use strict';

const { parse, MAX_DEPTH } = require('./shell-words.js');
const { gitRule } = require('./git-rules.js');
const { fsRule, DEVICE, DISK } = require('./fs-rules.js');
const { dataRule } = require('./data-rules.js');
const { isAnchored, joinBase } = require('./paths.js');

const KEYWORDS = new Set(['{', '%{', '}', '!', 'if', 'then', 'else', 'elif', 'while', 'until', 'do', 'time']);
const ASSIGNMENT = /^[A-Za-z_]\w*\+?=/;
const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'ash', 'fish']);
const PIPE_SHELLS = new Set([...SHELLS, 'su', 'iex', 'invoke-expression']);
const CD_COMMANDS = new Set(['cd', 'pushd', 'set-location', 'sl']);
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
  busybox: [],
  nohup: [],
  'foreach-object': [],
  '%': [],
  command: [],
  builtin: [],
  exec: [],
  setsid: [],
};

const programName = (word) =>
  word.replace(/\\/g, '/').split('/').pop().toLowerCase().replace(/\.(exe|cmd|bat)$/, '');

/** The replacement string of `xargs -I`, when one is used. */
function placeholderOf(options) {
  for (const [i, option] of options.entries()) {
    if (option === '-I') return options[i + 1] ?? null;
    const attached = /^(?:-I|-i|--replace=)(.+)$/.exec(option);
    if (attached) return attached[1];
    if (option === '-i' || option === '--replace') return '{}';
  }
  return null;
}

/** Strips keywords, assignments and launchers from the front of a command. */
function unwrap(words) {
  const fed = { stdinTargets: false, placeholder: null };
  let at = 0;
  for (;;) {
    while (at < words.length && (KEYWORDS.has(words[at]) || ASSIGNMENT.test(words[at]))) at += 1;
    if (at >= words.length) return { program: '', args: [], ...fed };
    // PowerShell allows a script block brace against the command: `%{rm $_}`.
    const head = words[at].replace(/^(%?\{)+/, '');
    // `\rm` and `C:\tools\git.exe` must still be recognised.
    const program = programName(head.replace(/^\\(?=\w+$)/, ''));
    if (!Object.hasOwn(WRAPPERS, program)) {
      const args = words.slice(at + 1);
      if (head !== words[at] && args.length) args.push(args.pop().replace(/\}$/, ''));
      return { program, args, ...fed };
    }
    let i = at + 1;
    while (i < words.length && (words[i].startsWith('-') || ASSIGNMENT.test(words[i]))) {
      i += WRAPPERS[program].includes(words[i]) ? 2 : 1;
    }
    if (program === 'xargs') {
      fed.stdinTargets = true;
      fed.placeholder = placeholderOf(words.slice(at + 1, i));
    }
    at = program === 'timeout' ? i + 1 : i; // timeout takes a duration first
  }
}

/** A command line passed as an argument, plus whether it is for a Windows shell. */
function embedded(program, args, command) {
  if (SHELLS.has(program)) {
    const at = args.findIndex((arg) => /^-[A-Za-z]*c$/.test(arg));
    if (at !== -1) return { text: args[at + 1] ?? '' };
    return command.heredoc ? { text: command.heredoc } : null;
  }
  if (program === 'su') {
    const at = args.findIndex((arg) => /^(-[A-Za-z]*c|--(session-)?command)$/.test(arg));
    if (at !== -1) return { text: args[at + 1] ?? '' };
    const eq = args.find((arg) => /^--(session-)?command=/.test(arg));
    return eq ? { text: eq.slice(eq.indexOf('=') + 1) } : null;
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

const SSH_WITH_VALUE = new Set([
  '-B', '-b', '-c', '-D', '-E', '-e', '-F', '-I', '-i', '-J',
  '-L', '-l', '-m', '-O', '-o', '-p', '-Q', '-R', '-S', '-W', '-w',
]);
const CONTAINER_CLIENTS = new Set(['docker', 'docker-compose', 'podman', 'kubectl']);
const CONTAINER_GLOBAL_WITH_VALUE = new Set([
  '-H', '--host', '--context', '-c', '--config', '-l', '--log-level',
  '-n', '--namespace', '--kubeconfig',
]);
const COMPOSE_WITH_VALUE = new Set([
  '-f', '--file', '-p', '--project-name', '--env-file', '--profile',
  '--project-directory', '--ansi', '--progress', '--parallel',
]);
const EXEC_WITH_VALUE = new Set([
  '-u', '--user', '-w', '--workdir', '-e', '--env', '--env-file',
  '-n', '--namespace', '--index', '-c', '--container', '--detach-keys', '--pod-running-timeout',
]);

function skipOpts(args, start, withValue) {
  let i = start;
  while (i < args.length && args[i].startsWith('-') && args[i].length > 1 && args[i] !== '--') {
    const arg = args[i];
    if (arg.startsWith('--')) {
      i += withValue.has(arg) ? 2 : 1;
      continue;
    }
    let consumedNext = false;
    for (let j = 1; j < arg.length; j += 1) {
      if (withValue.has(`-${arg[j]}`)) {
        consumedNext = j === arg.length - 1;
        break;
      }
    }
    i += consumedNext ? 2 : 1;
  }
  return i;
}

/** Remote command passed to ssh (after options and destination host). */
function sshCommand(args) {
  let i = skipOpts(args, 0, SSH_WITH_VALUE);
  if (args[i] === '--') i += 1;
  i += 1; // destination host
  i = skipOpts(args, i, SSH_WITH_VALUE);
  if (args[i] === '--') i += 1;
  const rest = args.slice(i);
  return rest.length ? rest : null;
}

/** Command executed inside a container via docker/podman/kubectl exec. */
function containerExecCommand(program, args) {
  let i = skipOpts(args, 0, CONTAINER_GLOBAL_WITH_VALUE);
  if ((program === 'docker' || program === 'podman') && args[i] === 'compose') {
    i = skipOpts(args, i + 1, COMPOSE_WITH_VALUE);
  } else if (program === 'docker-compose') {
    i = skipOpts(args, i, COMPOSE_WITH_VALUE);
  }
  if (args[i] !== 'exec') return null;
  i = skipOpts(args, i + 1, EXEC_WITH_VALUE);
  if (args[i] === '--') i += 1;
  else {
    i += 1; // container / service / pod name
    if (program === 'kubectl') {
      const dd = args.indexOf('--', i);
      if (dd !== -1) i = dd + 1;
    } else if (args[i] === '--') i += 1;
  }
  const rest = args.slice(i);
  return rest.length ? rest : null;
}

function findExecCommands(args) {
  const out = [];
  for (let i = 0; i < args.length; i += 1) {
    if (!/^-(exec|execdir|ok|okdir)$/.test(args[i])) continue;
    const end = args.findIndex((arg, j) => j > i && (arg === ';' || arg === '+'));
    const segment = args.slice(i + 1, end === -1 ? args.length : end);
    if (segment.length) out.push(segment);
    if (end !== -1) i = end;
  }
  return out;
}

function nextCwd(current, program, args) {
  const raw = args.find((arg) => arg !== '--' && !/^-[A-Za-z]+$/.test(arg));
  if (!raw) return program === 'pushd' ? current : '~';
  if (raw === '-') return null;
  if (isAnchored(raw)) return raw;
  return current ? joinBase(current, raw) : null;
}

const found = (reason) => ({ reason, complete: true });

function check(command, windows, depth, cwd = null) {
  if (command.redirects.some((target) => DEVICE.test(target) && /\/(sd|nvme|hd|disk)/.test(target))) {
    return found(DISK);
  }
  const { program, args, stdinTargets, placeholder } = unwrap(command.words);
  if (!program) return found(null);
  if ((program === 'powershell' || program === 'pwsh') &&
      args.some((arg) => /^-e(nc(odedcommand)?)?$/i.test(arg))) {
    return found('Encoded PowerShell command cannot be inspected.');
  }
  const inner = embedded(program, args, command);
  if (command.piped && (PIPE_SHELLS.has(program) ||
      ((program === 'cmd' || program === 'powershell' || program === 'pwsh') && !inner))) {
    return found('Piping input into a shell cannot be inspected.');
  }
  if (inner && depth < MAX_DEPTH) {
    return scan(inner.text, inner.windows ?? windows, depth + 1, cwd);
  }
  if (program === 'ssh' && depth < MAX_DEPTH) {
    const remote = sshCommand(args);
    if (remote) {
      const sub = remote.length === 1
        ? scan(remote[0], false, depth + 1, null)
        : check(
          { words: remote, redirects: [], heredoc: '', piped: false, pipedTo: null, pipedFrom: null },
          false, depth + 1, null,
        );
      if (sub.reason) return sub;
    }
  }
  if (CONTAINER_CLIENTS.has(program) && depth < MAX_DEPTH) {
    const segment = containerExecCommand(program, args);
    if (segment) {
      const sub = check(
        { words: segment, redirects: [], heredoc: '', piped: false, pipedTo: null, pipedFrom: null },
        false, depth + 1, null,
      );
      if (sub.reason) return sub;
    }
  }
  if (program === 'find' && depth < MAX_DEPTH) {
    for (const segment of findExecCommands(args)) {
      const sub = check(
        { words: segment, redirects: [], heredoc: '', piped: false, pipedTo: null, pipedFrom: null },
        windows, depth + 1, cwd,
      );
      if (sub.reason) return sub;
    }
  }
  const context = { stdinTargets, placeholder, piped: command.piped, pipedFrom: command.pipedFrom, cwd };
  return found(
    (program === 'git' ? gitRule(args) : null) ??
      fsRule(program, args, context) ??
      dataRule(program, args, command),
  );
}

function scan(text, windows, depth, initialCwd = null) {
  const parsed = parse(text, { windows });
  let { complete } = parsed;
  let cwd = initialCwd;
  for (const command of parsed.commands) {
    const result = check(command, windows, depth, cwd);
    if (result.reason) return result;
    const { program, args } = unwrap(command.words);
    if (CD_COMMANDS.has(program) && !command.pipedTo) cwd = nextCwd(cwd, program, args);
    complete &&= result.complete;
  }
  return { reason: null, complete };
}

/**
 * Returns why a command should be confirmed, or null. Both quoting dialects are
 * tried because the same hook serves POSIX shells and PowerShell.
 */
function evaluate(commandLine) {
  // Not inlined into `for…of`: CodeQL's parser reads the regex there as division.
  const dialects = /[\\`]/.test(commandLine) ? [false, true] : [false];
  let complete = false;
  for (const windows of dialects) {
    const result = scan(commandLine, windows, 0);
    if (result.reason) return result.reason;
    complete ||= result.complete;
  }
  return complete ? null : 'A quote or substitution is never closed, so this cannot be inspected.';
}

module.exports = { evaluate };
