// Runs sanitize.yml's own shell steps against the contexts GitHub gives each
// event and caller, so the choice of scanner is tested by behaviour. What GitHub
// puts in those contexts is assumed here; only a real run can show that.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SH, posix, repo, run, tmpDir, write } from './helpers.mjs';

const WORKFLOW = fs.readFileSync(repo('.github/workflows/sanitize.yml'), 'utf8').replace(/\r\n/g, '\n');

const STEPS = WORKFLOW.split('\n    steps:\n')[1]
  .split(/(?:^|\n) {6}- name: /)
  .slice(1)
  .map((text) => ({ name: text.split('\n', 1)[0], text }));

function step(name) {
  const found = STEPS.find((s) => s.name === name);
  assert.ok(found, `no step named "${name}"`);
  return found.text;
}

/** The `env:` mapping and `run:` script of a step. */
function shellStep(name) {
  const text = step(name);
  const env = /\n {8}env:\n((?: {10}.*\n)+)/.exec(text);
  const script = /\n {8}run: \|\n((?: {10}.*(?:\n|$)|\n)+)/.exec(text);
  assert.ok(env && script, `step "${name}" needs env and run blocks`);
  return {
    env: env[1].trimEnd().split('\n').map((line) => /^ +(\w+): (.*)$/.exec(line).slice(1)),
    script: script[1].replace(/^ {10}/gm, ''),
  };
}

// Only plain context lookups are understood; anything cleverer in the step's
// env would need this evaluator to learn it first.
function evaluate(expression, context) {
  const match = /^\$\{\{ ([A-Za-z_][\w.-]*) \}\}$/.exec(expression);
  assert.ok(match, `not a plain context lookup: ${expression}`);
  return String(match[1].split('.').reduce((value, key) => value?.[key], context) ?? '');
}

const PLAYBOOKS = 'HelperSetu/coding-playbooks';
const CALLER = 'octo-org/app';
const FILE_SHA = 'f'.repeat(40);
const BASE_SHA = 'b'.repeat(40);

/**
 * `repository` is the one whose run this is (github.repository, the caller when
 * called). `file` is job.workflow_*, the workflow file that defines the job.
 */
function contexts({ event = 'push', repository = PLAYBOOKS, pr = false, ref = '', file = {} } = {}) {
  return {
    inputs: { ref },
    job: { workflow_repository: PLAYBOOKS, workflow_sha: FILE_SHA, ...file },
    github: {
      event_name: event,
      repository,
      event: pr ? { pull_request: { base: { sha: BASE_SHA } } } : {},
    },
  };
}

/** What GitHub Enterprise Server leaves out. */
const NO_FILE_CONTEXT = { workflow_repository: undefined, workflow_sha: undefined };

function choose(t, options) {
  const { env, script } = shellStep('Choose the scanner source');
  const dir = tmpDir(t);
  const output = write(dir, 'output', '');
  const file = write(dir, 'step.sh', script);
  const values = Object.fromEntries(env.map(([name, expr]) => [name, evaluate(expr, contexts(options))]));
  const { code, out } = run(SH, [posix(file)], {
    env: { ...process.env, ...values, GITHUB_OUTPUT: posix(output) },
  });
  const chosen = Object.fromEntries(
    fs.readFileSync(output, 'utf8').split('\n').filter(Boolean).map((line) => line.split('=')),
  );
  return { code, out, source: code === 0 ? `${chosen.repository}@${chosen.ref}` : null };
}

const CASES = [
  // This repository's own runs.
  ['own push', {}, `${PLAYBOOKS}@${FILE_SHA}`],
  ['own schedule', { event: 'schedule' }, `${PLAYBOOKS}@${FILE_SHA}`],
  ['own workflow_dispatch', { event: 'workflow_dispatch' }, `${PLAYBOOKS}@${FILE_SHA}`],
  ['own pull_request', { event: 'pull_request', pr: true }, `${PLAYBOOKS}@${BASE_SHA}`],
  ['own pull_request_review', { event: 'pull_request_review', pr: true }, `${PLAYBOOKS}@${BASE_SHA}`],
  // A workflow of this repository calling this one looks like its own run.
  ['same-repository call with a ref on push', { ref: 'v9' }, `${PLAYBOOKS}@v9`],
  ['same-repository call with a ref on pull_request',
    { event: 'pull_request', pr: true, ref: 'v9' }, `${PLAYBOOKS}@${BASE_SHA}`],
  ['same repository spelled in another case',
    { event: 'pull_request', pr: true, file: { workflow_repository: PLAYBOOKS.toLowerCase() } },
    `${PLAYBOOKS.toLowerCase()}@${BASE_SHA}`],
  // Remote callers. Their base commit says nothing about where the scanner is.
  ['remote push', { repository: CALLER }, `${PLAYBOOKS}@${FILE_SHA}`],
  ['remote pull_request', { repository: CALLER, event: 'pull_request', pr: true }, `${PLAYBOOKS}@${FILE_SHA}`],
  ['remote schedule', { repository: CALLER, event: 'schedule' }, `${PLAYBOOKS}@${FILE_SHA}`],
  ['remote workflow_dispatch', { repository: CALLER, event: 'workflow_dispatch' }, `${PLAYBOOKS}@${FILE_SHA}`],
  ['remote caller passing a ref', { repository: CALLER, ref: 'v9' }, `${PLAYBOOKS}@v9`],
  ['a fork calling the upstream workflow',
    { repository: 'someone/coding-playbooks', event: 'pull_request', pr: true }, `${PLAYBOOKS}@${FILE_SHA}`],
  ['no job.workflow_*, ref passed',
    { repository: CALLER, ref: 'v9', file: NO_FILE_CONTEXT }, `${PLAYBOOKS}@v9`],
];

const UNDETERMINED = [
  ['no job.workflow_* on a remote push', { repository: CALLER, file: NO_FILE_CONTEXT }],
  ['no job.workflow_* on an own push', { file: NO_FILE_CONTEXT }],
  ['no job.workflow_* on a pull_request', { event: 'pull_request', pr: true, file: NO_FILE_CONTEXT }],
  ['no job.workflow_repository, only a commit', { repository: CALLER, file: { workflow_repository: undefined } }],
  ['no job.workflow_sha on a remote push', { repository: CALLER, file: { workflow_sha: undefined } }],
];

describe('sanitize.yml scanner source', () => {
  for (const [name, options, expected] of CASES) {
    it(`${name}`, (t) => {
      const { code, out, source } = choose(t, options);
      assert.equal(code, 0, out);
      assert.equal(source, expected, out);
    });
  }

  for (const [name, options] of UNDETERMINED) {
    it(`fails closed: ${name}`, (t) => {
      const { code, out } = choose(t, options);
      assert.equal(code, 1, out);
      assert.match(out, /::error::/);
    });
  }

  it('fetches exactly the chosen source, on every event', () => {
    for (const name of ['Choose the scanner source', 'Fetch the scanner', 'Run sanitization scanner']) {
      assert.doesNotMatch(step(name), /\n {8}if:/, `"${name}" must not be conditional`);
    }
    const fetched = step('Fetch the scanner');
    assert.match(fetched, /\n {10}repository: \$\{\{ steps\.scanner\.outputs\.repository \}\}\n/);
    assert.match(fetched, /\n {10}ref: \$\{\{ steps\.scanner\.outputs\.ref \}\}\n/);
    const checkouts = STEPS.filter((s) => s.text.includes('uses: actions/checkout@'));
    assert.deepEqual(checkouts.map((s) => s.name), ['Checkout caller repository', 'Fetch the scanner']);
    for (const { text } of checkouts) {
      assert.match(text, /uses: actions\/checkout@[0-9a-f]{40} /);
      assert.match(text, /persist-credentials: false/);
    }
  });

  it('runs the fetched scanner, never the one in the scanned tree', (t) => {
    const workspace = tmpDir(t);
    const runnerTemp = tmpDir(t);
    write(workspace, 'scripts/sanitize-scan.sh', 'echo CALLER-SCANNER-RAN\n');
    write(workspace, '.playbooks-scanner/scripts/sanitize-scan.sh', 'echo FETCHED-SCANNER-RAN "$@"\n');
    const file = write(tmpDir(t), 'step.sh', shellStep('Run sanitization scanner').script);
    const { code, out } = run(SH, [posix(file)], {
      cwd: workspace,
      env: { ...process.env, RUNNER_TEMP: posix(runnerTemp) },
    });
    assert.equal(code, 0, out);
    assert.match(out, /^FETCHED-SCANNER-RAN \.$/m);
    assert.doesNotMatch(out, /CALLER-SCANNER-RAN/);
  });
});
