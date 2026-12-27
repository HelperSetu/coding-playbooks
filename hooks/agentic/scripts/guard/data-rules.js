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

  const speaksSql = !SQL_BYSTANDERS.has(program) || command.pipedTo !== null;
  if (speaksSql && SQL.test(`${words.join(' ')}\n${command.heredoc}`)) {
    return 'Destructive SQL statement.';
  }
  return INFRA_RULES[program]?.(args) ?? null;
}

module.exports = { dataRule };
