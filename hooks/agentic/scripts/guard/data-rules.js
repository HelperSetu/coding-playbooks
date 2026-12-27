/**
 * Databases, containers and infrastructure.
 * Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0) — Star if useful.
 */
'use strict';

const SQL = /\b(drop\s+(database|schema|table)\b|truncate\s+(table\s+)?[\w"`[])/i;
/** Programs whose arguments merely mention SQL. */
const SQL_BYSTANDERS = new Set([
  'git', 'gh', 'grep', 'egrep', 'fgrep', 'rg', 'ag', 'ack', 'findstr', 'select-string', 'echo',
  'printf', 'write-output', 'write-host', 'cat', 'less', 'head', 'tail', 'sed', 'awk', 'truncate',
]);
/** Piped text stays text when everything downstream is one of these. */
const TEXT_FILTERS = new Set([
  'head', 'tail', 'grep', 'egrep', 'fgrep', 'rg', 'wc', 'sort', 'uniq', 'less', 'more', 'cut', 'tr',
  'tee', 'column', 'nl', 'cat', 'sed', 'awk', 'jq', 'findstr', 'select-string', 'select-object',
  'sort-object', 'measure-object', 'format-table', 'out-host', 'out-null',
]);
/** Their arguments are test names. */
const TEST_RUNNERS = new Set(['jest', 'vitest', 'pytest', 'mocha', 'ava', 'playwright', 'cypress']);
/** Programs that start another tool named in their arguments. */
const TOOL_RUNNERS = new Set(['npx', 'bunx', 'npm', 'pnpm', 'yarn', 'bun', 'uv', 'poetry', 'pipenv']);

const nameOf = (word) =>
  word.split(/[\\/]/).pop().toLowerCase().replace(/\.(exe|cmd|bat)$/, '').replace(/@.*$/, '');

/** Only the program being run counts: a database may be called `pytest`. */
function runsTests(program, args) {
  if (TEST_RUNNERS.has(program)) return true;
  if (/^(python[\d.]*|py)$/.test(program)) {
    return args[0] === '-m' && TEST_RUNNERS.has(args[1]);
  }
  if (!TOOL_RUNNERS.has(program)) return false;
  const tool = args.find((arg) => !arg.startsWith('-') && !['exec', 'run', 'dlx', 'x'].includes(arg));
  return tool === 'test' || (tool !== undefined && TEST_RUNNERS.has(nameOf(tool)));
}

function staysText(command) {
  for (let next = command.pipedTo; next; next = next.pipedTo) {
    if (!TEXT_FILTERS.has(nameOf(next.words[0] ?? ''))) return false;
  }
  return true;
}

const has = (args, ...names) => args.some((arg) => names.includes(arg));

function prisma(words) {
  const at = words.findIndex((word) => /(^|\/)prisma(@.*)?$/.test(word));
  if (at === -1) return null;
  const rest = words.slice(at + 1);
  if (has(rest, 'migrate') && has(rest, 'reset')) {
    return 'Prisma migrate reset drops and recreates the database.';
  }
  return has(rest, '--force-reset', '--accept-data-loss')
    ? 'This Prisma command can delete database data.'
    : null;
}

function docker(args) {
  const volumes = has(args, '-v', '--volumes');
  if (has(args, 'down') && volumes) return 'Compose down with volumes deletes stored data.';
  if (has(args, 'volume') && has(args, 'rm', 'prune', 'remove')) return 'This deletes Docker volumes.';
  if (has(args, 'system') && has(args, 'prune') && has(args, '--volumes')) {
    return 'This prune deletes Docker volumes.';
  }
  return null;
}

function terraform(args) {
  // `plan -destroy` only previews.
  if (args.find((arg) => !arg.startsWith('-')) === 'plan') return null;
  return has(args, 'destroy', '-destroy') ? 'This destroys managed infrastructure.' : null;
}

function kubectl(args) {
  return has(args, 'delete') && has(args, 'ns', 'namespace', 'namespaces', '--all')
    ? 'This deletes a namespace or every matching resource.'
    : null;
}

const INFRA_RULES = {
  docker,
  'docker-compose': (args) => docker(args),
  podman: docker,
  terraform,
  tofu: terraform,
  kubectl,
  dropdb: () => 'dropdb deletes a database.',
};

/**
 * @param {string} program lower-case program name
 * @param {object} command parsed command, including heredoc and pipe target
 */
function dataRule(program, args, command) {
  const words = [program, ...args];
  const prismaReason = prisma(words);
  if (prismaReason) return prismaReason;

  const mentionsOnly = SQL_BYSTANDERS.has(program) || runsTests(program, args);
  const speaksSql = !mentionsOnly || !staysText(command);
  if (speaksSql && SQL.test(`${words.join(' ')}\n${command.heredoc}`)) {
    return 'Destructive SQL statement.';
  }
  return INFRA_RULES[program]?.(args) ?? null;
}

module.exports = { dataRule };
