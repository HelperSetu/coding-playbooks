// Shared test helpers. Zero third-party dependencies.
import { spawnSync, spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const repo = (...parts) => path.join(ROOT, ...parts);

/** Forward-slash path that both sh and PowerShell accept. */
export const posix = (p) => p.replace(/\\/g, '/');

export function tmpDir(t, prefix = 'pb-') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

export function write(dir, rel, content) {
  const file = path.join(dir, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}

export const read = (dir, rel) => fs.readFileSync(path.join(dir, rel), 'utf8');

export function run(cmd, args, options = {}) {
  const res = spawnSync(cmd, args, { encoding: 'utf8', ...options });
  if (res.error) throw res.error;
  return { code: res.status, out: `${res.stdout}${res.stderr}`, stdout: res.stdout };
}

/** Async variant, needed when the test process also serves HTTP. */
export function runAsync(cmd, args, options = {}) {
  return new Promise((resolve, reject) => {
    const { input, ...rest } = options;
    const child = spawn(cmd, args, rest);
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, out }));
    child.stdin.end(input ?? '');
  });
}

export function gitRepo(t) {
  const dir = tmpDir(t, 'pb-git-');
  const git = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: 'pipe' });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.com');
  git('config', 'commit.gpgsign', 'false');
  git('config', 'core.autocrlf', 'false');
  git('config', 'core.hooksPath', '.git/hooks');
  return { dir, git };
}

function which(names) {
  for (const name of names) {
    const probe = spawnSync(name, ['-NoProfile', '-Command', 'exit 0'], { stdio: 'ignore' });
    if (!probe.error && probe.status === 0) return name;
  }
  return null;
}

export const powershell = which(process.platform === 'win32' ? ['pwsh', 'powershell'] : ['pwsh']);

export function psArgs(script, ...args) {
  let file = script;
  if (process.env.PLAYBOOKS_PS_COVERAGE_DIR) {
    // The tracer takes the script from the environment so that `$args` keeps
    // its parameter names when forwarded.
    process.env.PS_COVERAGE_TARGET = script;
    file = repo('tests/ps-trace.ps1');
  }
  return [
    '-NoProfile',
    '-NonInteractive',
    ...(process.platform === 'win32' ? ['-ExecutionPolicy', 'Bypass'] : []),
    '-File',
    file,
    ...args,
  ];
}

// Synthetic credentials are assembled at run time so that no scanner (ours,
// gitleaks, or the host's push protection) flags this test suite itself.
const body = (n, alphabet = 'aB3dE6gH9jK2mN5pQ8sT1vW4yZ7') =>
  Array.from({ length: n }, (_, i) => alphabet[i % alphabet.length]).join('');
const join = (...parts) => parts.join('');

export const SECRETS = {
  'github classic token': join('gh', 'p_', body(36)),
  'github app token': join('gh', 's_', body(36)),
  'github fine-grained token': join('github_', 'pat_', body(22), '_', body(59)),
  'github stateless app token': join('gh', 's_', '1234567_', 'eyJ', body(60), '.', body(80), '.', body(40)),
  'gitlab routable token': join('gl', 'pat-', body(40), '.', '01.abc1234'),
  'slack user token': join('xo', 'xp-', '123456789012-123456789012-123456789012-', body(32)),
  'twilio api key': join('S', 'K', body(32, 'abcdef0123456789')),
  'dodo payments key': join('dodo_', 'live_', body(32)),
  'discord webhook': join('https://discord', '.com/api/webhooks/', '123456789012345678/', body(68)),
  'stripe live secret key': join('sk_', 'live_', body(24)),
  'stripe restricted key': join('rk_', 'live_', body(24)),
  'stripe webhook secret': join('wh', 'sec_', body(32)),
  'anthropic api key': join('sk-', 'ant-', 'api03-', body(40), '-', body(40), 'AA'),
  'openai project key': join('sk-', 'proj-', body(40), '_', body(30)),
  'openai service account key': join('sk-', 'svcacct-', body(40), '-', body(30)),
  'openai legacy key': join('sk', '-', body(48)),
  'slack bot token': join('xo', 'xb-', '123456789012-1234567890123-', body(24)),
  'slack app token': join('xa', 'pp-1-', 'A0123456789-1234567890123-', body(40, 'abcdef0123456789')),
  'slack webhook': join('https://hooks.', 'slack.com/services/', 'T0123456/B0123456/', body(24)),
  'aws access key id': join('AK', 'IA', body(16, 'ABCDEFGHIJKLMNOP234567')),
  'aws temporary key id': join('AS', 'IA', body(16, 'ABCDEFGHIJKLMNOP234567')),
  'google api key': join('AI', 'za', body(35)),
  'google oauth secret': join('GOC', 'SPX-', body(28)),
  'gitlab token': join('gl', 'pat-', body(20)),
  'npm token': join('np', 'm_', body(36)),
  'pypi token': join('pypi-', 'AgEIcHlwaS5vcmc', body(60)),
  'sendgrid key': join('S', 'G.', body(22), '.', body(43)),
  'hugging face token': join('h', 'f_', body(34, 'abcdefghijklmnopqrstuvwxyz')),
  'razorpay live key id': join('rzp_', 'live_', body(14)),
  'digitalocean token': join('dop_', 'v1_', body(64, 'abcdef0123456789')),
  'shopify token': join('shp', 'at_', body(32, 'abcdef0123456789')),
  'supabase secret key': join('sb_', 'secret_', body(31)),
  'telegram bot token': join('1234567890', ':AA', body(33)),
  'private key block': join('-----BEGIN ', 'PRIVATE KEY-----'),
  'encrypted private key block': join('-----BEGIN ENCRYPTED ', 'PRIVATE KEY-----'),
  'pgp private key block': join('-----BEGIN PGP ', 'PRIVATE KEY BLOCK-----'),
  'mongodb srv url': join('mongodb+srv://', 'admin:', 'S3cr3tPw0rd', '@cluster0.abcde.mongodb.net/db'),
  'postgres url': join('postgres://', 'app:', 'Zk9q2LmN4x', '@db.internal.acme.io:5432/app'),
  'redis url without user': join('rediss://', ':', 'Zk9q2LmN4x', '@cache.acme.io:6380'),
  'https basic auth url': join('https://', 'deploy:', 'Zk9q2LmN4x', '@git.acme.io/repo.git'),
  'azure storage key': join('AccountName=a;Account', 'Key=', body(86), '=='),
  'unix home path': join('/', 'home/', 'jdoe/projects/app'),
  'windows home path': join('C:', '\\', 'Users', '\\', 'jdoe', '\\', 'app'),
  'openrouter key': join('sk-or-', 'v1-', body(64, 'abcdef0123456789')),
  'groq key': join('gs', 'k_', body(52)),
  'xai key': join('xa', 'i-', body(80)),
  'replicate token': join('r8', '_', body(37)),
  'aws secret access key': join('aws_secret_access_', 'key = ', body(40)),
  'supabase service role jwt': join(
    'eyJ', body(33), '.',
    Buffer.from('{"iss":"supabase","ref":"abc","role":"service_role","iat":1}').toString('base64url'),
    '.', body(43),
  ),
  'sqlalchemy database url': join('postgresql+psycopg2://', 'admin:', 'Zk9q2LmN4x', '@db.acme.io/app'),
  'escaped windows home path': join('C:', '\\\\', 'Users', '\\\\', 'jdoe', '\\\\', 'app'),
};

const RAND40 = body(40);
/** Keyword/header assignment cases mapped to filename -> content. */
export const KEYWORD_SECRETS = {
  'internal-token.txt': `${join('INTERNAL', '_TOKEN')}=${RAND40}\n`,
  'password-colon.yaml': `${join('pass', 'word')}: ${RAND40}\n`,
  'apikey-camel.js': `${join('api', 'Key')} = "${RAND40}"\n`,
  'pk-live.txt': `key = ${join('pk', '_live_', RAND40)}\n`,
  'signing-and-pwd.txt':
    `${join('WEBHOOK_SIGNING', '_KEY')}=${RAND40}\n${join('SERVICE', '_PWD')}=${RAND40}\n`,
  'signing-hyphen.yaml': `${join('signing', '-key')}: ${RAND40}\n`,
  'bearer.txt': `Authorization: ${join('Bea', 'rer')} ${RAND40}\n`,
  'go-authtoken.go': `${join('auth', 'Token')} := "${RAND40}"\n`,
  'quoted-token.js': `const token = "${RAND40}";\n`,
  'yaml-token.yml': `api_token: ${RAND40}\n`,
  'todo-prefix.env': `DB_${'PASSWORD'}=todo${RAND40}\n`,
  'sample-prefix.env': `API_${'KEY'}=sample${RAND40}\n`,
  'example-prefix.env': `${join('SEC', 'RET')}=example${RAND40}\n`,
  'placeholder-prefix.env': `${join('API', '_KEY')}=placeholder${RAND40}\n`,
  'changeme-prefix.env': `${join('API', '_KEY')}=changeme${RAND40}\n`,
  'db-password-env.env': `DB_${'PASSWORD'}=${RAND40}\n`,
  'db-password-yaml.yml': `db_${'password'}: ${RAND40}\n`,
  'Dockerfile': `ENV DB_${'PASSWORD'}=${RAND40}\n`,
  'docker-run.sh': `docker run -e X_${'PASSWORD'}=${RAND40} app\n`,
  'app.properties': `${join('pass', 'word')}=${RAND40}\n`,
  'lower.env': `db_${'password'}=${RAND40}\n`,
  'midline.sh': `cd app && ${'TOKEN'}=${RAND40} ./deploy\n`,
  'url-param.go': `const u = "https://example.com/cb?access_token=${RAND40}"\n`,
  'url-param.txt': `https://example.com/cb?access_token=${RAND40}\n`,
  'yaml-brace.yml': `api_key: ab{cd}${RAND40}\n`,
  'yaml-dot.yml': `api_key: ab.cd.${RAND40}\n`,
  'yaml-paren.yml': `password: ab(cd)${RAND40}\n`,
  'sample-dash.txt': `DB_${'PASSWORD'}=sample-${RAND40}\n`,
  'todo-underscore.txt': `DB_${'PASSWORD'}=todo_${RAND40}\n`,
};
export const KEYWORD_SECRET_VALUE = RAND40;

/** Values that look close to a rule but must not fail a build (config/docs/prose). */
export const BENIGN = [
  'DATABASE_URL=postgres://user:password@localhost:5432/app_dev',
  'DATABASE_URL=postgres://app:app_dev@127.0.0.1:5432/app',
  'url: postgres://${DB_USER}:${DB_PASSWORD}@db:5432/app',
  'uri: mongodb+srv://<user>:<password>@cluster0.example.mongodb.net',
  'see https://github.com/org/repo/blob/main/README.md',
  'ssh://git@github.com/org/repo.git',
  'task-runner-configuration-and-orchestration-settings',
  'risk-assessment-of-the-dependency-upgrade-plan-phase',
  'const sk = "sk-your-key-here";',
  'AKIA is the prefix of an access key id',
  'gh_token_placeholder',
  'INTERNAL_TOKEN=CHANGE_ME_PLEASE',
  'password: ${DB_PASSWORD}',
  'DB_PASSWORD=$DB_PASSWORD',
  'api_key: {{ .Values.apiKey }}',
  'apiKey = "YOUR_API_KEY_HERE"',
  'signing-key: replace-with-signing-key',
  'SERVICE_PWD=PLACEHOLDER_VALUE',
  'Authorization: Bearer <your-token>',
  'Authorization: Bearer your-token-goes-here-123',
  'Authorization: Bearer replace-with-api-token',
  'token: string',
  'password: null',
  'DB_PASSWORD=example-value',
  'API_KEY=sample_key',
  'SECRET="placeholder"',
  'DB_PASSWORD=todo-fill-in',
  'DB_PASSWORD=changeme_in_production',
  'DB_PASSWORD=example_password',
  'API_KEY=dummy-secret',
  'DB_PASSWORD=CHANGE_ME_PASSWORD',
  'db_password = var.db_password',
  'token: opaque',
];

/** Source-code references and naming constants that must not fail a build. */
export const BENIGN_CODE = [
  'const token = req.headers.authorization;',
  '  token = getSessionToken();',
  'const auth = { token: req.headers.authorization, ok: true };',
  'const body = {"api_key": opSecret};',
  'const claims = {"access_token": rand.Text()};',
  'password := cfg.Password',
  'password: cfg.Password',
  'const secret = mySecret;',
  'const apiKey = getApiKey();',
  'authToken := os.Getenv("AUTH_TOKEN")',
  'authToken := "CHANGE_ME_PLEASE"',
  'HeaderInternalToken = "X-Internal-Token"',
  'EnvInternalCallToken = "INTERNAL_CALL_TOKEN"',
  'EnvInternalToken = "INTERNAL_TOKEN"',
  'KindAPIKey = "api_key"',
];

/** Shell working-directory variables, which end in PWD without being passwords. */
export const SHELL_DIRECTORY_VARS = [
  'OLDPWD=/srv/app/releases',
  'export OLDPWD=/srv/app/releases/',
  `OLD${'PWD'}="/var/lib/app-1.2/current"`,
  '  PWD=/usr/src/app',
  'cd /tmp && OLDPWD=/srv/app ./run.sh',
];

/** Keyword arguments that pass a looked-up value on, one per source line. */
export const CODE_LOOKUPS = [
  '    API_KEY=settings.api_key,',
  '    API_KEY=self.config.API_KEY',
  '    TOKEN=response.access_token;',
  '    SECRET_KEY=secret_key)',
  '    API_KEY=openai_api_key,',
  '    PASSWORD=db_password,  # injected by the caller',
  '    TOKEN=get_token(),',
  '    API_KEY=settings.get_api_key())',
  '    API_KEY=settings["api_key"],',
  "    API_KEY=config.get('OPENAI_API_KEY'),",
];

/** The POSIX shell under test; the coverage run points this at a kcov wrapper. */
export const SH = process.env.PLAYBOOKS_TEST_SH || 'sh';
