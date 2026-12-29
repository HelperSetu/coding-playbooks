/**
 * Databases, containers and infrastructure.
 * Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0)
 */
'use strict';

const SQL_DROP = /\b(drop\s+(database|schema|table)\b|truncate\s+(table\s+)?[\w"`[])/i;
const DELETE_FROM = /\bdelete\s+from\s+[\w"`[]/i;
/** Programs that execute SQL directly. */
const SQL_CLIENTS = new Set([
  'psql', 'mysql', 'mariadb', 'sqlite3', 'sqlite', 'sqlcmd', 'sqlplus', 'isql', 'osql',
  'cqlsh', 'clickhouse-client', 'cockroach', 'duckdb', 'snowsql', 'pgcli', 'mycli', 'litecli',
  'usql', 'turso', 'pscale', 'wrangler', 'supabase', 'prisma', 'drizzle-kit', 'heroku',
  'mongosh', 'mongo', 'neonctl', 'rails',
]);
/** Piped text stays text when everything downstream is one of these. */
const TEXT_FILTERS = new Set([
  'head', 'tail', 'grep', 'egrep', 'fgrep', 'rg', 'wc', 'sort', 'uniq', 'less', 'more', 'cut', 'tr',
  'tee', 'column', 'nl', 'cat', 'sed', 'awk', 'jq', 'findstr', 'select-string', 'select-object',
  'sort-object', 'measure-object', 'format-table', 'out-host', 'out-null',
]);

const nameOf = (word) =>
  word.split(/[\\/]/).pop().toLowerCase().replace(/\.(exe|cmd|bat)$/, '').replace(/@.*$/, '');

function isSqlClient(program, args) {
  if (SQL_CLIENTS.has(program)) return true;
  if (/^(python[\d.]*|py)$/.test(program)) return args.includes('dbshell');
  return (program === 'docker' || program === 'podman' || program === 'kubectl') &&
    args.some((arg) => SQL_CLIENTS.has(nameOf(arg)));
}

function hasDestructiveSql(text) {
  if (SQL_DROP.test(text)) return true;
  return text.split(';').some((stmt) => DELETE_FROM.test(stmt) && !/\bwhere\b/i.test(stmt));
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
  if (has(args, 'destroy', '-destroy')) return 'This destroys managed infrastructure.';
  if (has(args, 'apply') && args.some((arg) => /^-?-auto-approve(=true)?$/i.test(arg))) {
    return 'Applying Terraform changes without confirmation.';
  }
  return null;
}

function kubectl(args) {
  return has(args, 'delete') && has(args, 'ns', 'namespace', 'namespaces', '--all')
    ? 'This deletes a namespace or every matching resource.'
    : null;
}

function aws(args) {
  const positionals = args.filter((arg) => !arg.startsWith('-'));
  if (positionals[0] !== 's3') return null;
  if (positionals[1] === 'rb') return 'This deletes an S3 bucket.';
  return positionals[1] === 'rm' && has(args, '--recursive') && !has(args, '--dryrun')
    ? 'This recursively deletes S3 objects.'
    : null;
}

function isGhApiDelete(args) {
  const rest = args.slice(1);
  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i];
    if (arg === '--') break;
    if ((arg === '--method' || /^-[A-Za-z]*X$/.test(arg)) && /^delete$/i.test(rest[i + 1] ?? '')) {
      return true;
    }
    if (/^(--method=|-[A-Za-z]*X=?)delete$/i.test(arg)) return true;
  }
  return false;
}

function gh(args) {
  const positionals = args.filter((arg) => !arg.startsWith('-'));
  if (positionals[0] === 'repo' && positionals[1] === 'delete') {
    return 'This deletes a GitHub repository.';
  }
  if (positionals[0] === 'api' && isGhApiDelete(args.slice(args.indexOf('api')))) {
    return 'This sends a DELETE request through the GitHub API.';
  }
  return null;
}

const INFRA_RULES = {
  docker,
  'docker-compose': (args) => docker(args),
  podman: docker,
  terraform,
  tofu: terraform,
  kubectl,
  aws,
  gh,
  'redis-cli': (args) => (args.some((arg) => /^(flushall|flushdb)$/i.test(arg))
    ? 'This deletes all keys in Redis.'
    : null),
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

  const speaksSql = isSqlClient(program, args) || (command.pipedTo !== null && !staysText(command));
  if (speaksSql && hasDestructiveSql(`${words.join(' ')}\n${command.heredoc}`)) {
    return 'Destructive SQL statement.';
  }
  return INFRA_RULES[program]?.(args) ?? null;
}

module.exports = { dataRule };
