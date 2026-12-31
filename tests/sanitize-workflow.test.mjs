// Verifies sanitize.yml never runs a pull request's own copy of the scanner.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { repo } from './helpers.mjs';

const WORKFLOW = fs.readFileSync(repo('.github/workflows/sanitize.yml'), 'utf8');

function stepsOf(yaml) {
  const start = yaml.indexOf('\n    steps:\n');
  assert.notEqual(start, -1, 'expected a steps block in sanitize.yml');
  const body = yaml.slice(start + '\n    steps:\n'.length);
  return body.split(/(?:^|\n) {6}- name: /).slice(1).map((text) => ({
    name: text.split('\n', 1)[0].trim(),
    text,
  }));
}

describe('sanitize.yml scanner checkout trust boundary', () => {
  it('never checks out job.workflow_sha or inputs.ref on pull_request or push', () => {
    const steps = stepsOf(WORKFLOW);
    const dynamicRefCheckouts = steps.filter(
      (s) => s.text.includes('actions/checkout@') && /job\.workflow_sha|inputs\.ref/.test(s.text),
    );
    assert.ok(dynamicRefCheckouts.length > 0, 'expected a workflow_call scanner checkout step');
    for (const step of dynamicRefCheckouts) {
      assert.match(
        step.text,
        /^\s*if:\s*github\.event_name\s*==\s*'workflow_call'/m,
        `step "${step.name}" uses job.workflow_sha/inputs.ref without gating on workflow_call`,
      );
    }
  });

  it('checks out pull_request.base.sha for the scanner on pull_request', () => {
    const steps = stepsOf(WORKFLOW);
    const prStep = steps.find(
      (s) => s.text.includes('actions/checkout@') &&
        /if:\s*github\.event_name\s*==\s*'pull_request'/.test(s.text),
    );
    assert.ok(prStep, 'expected a pull_request-only scanner checkout step');
    assert.match(prStep.text, /ref:\s*\$\{\{\s*github\.event\.pull_request\.base\.sha\s*\}\}/);
    assert.match(prStep.text, /persist-credentials:\s*false/);
    assert.match(prStep.text, /sparse-checkout:\s*scripts/);
  });

  it('pins every actions/checkout step by SHA with persist-credentials: false', () => {
    const steps = stepsOf(WORKFLOW);
    const checkouts = steps.filter((s) => s.text.includes('uses: actions/checkout@'));
    assert.ok(checkouts.length >= 3, 'expected caller, pull_request, and workflow_call checkouts');
    for (const step of checkouts) {
      assert.match(step.text, /uses:\s*actions\/checkout@[0-9a-f]{40}\b/);
      assert.match(step.text, /persist-credentials:\s*false/);
    }
  });

  it('only requires workflow_call scanner version on workflow_call', () => {
    const steps = stepsOf(WORKFLOW);
    const req = steps.find((s) => s.name === 'Require a scanner version');
    assert.ok(req, 'expected Require a scanner version step');
    assert.match(req.text, /^\s*if:\s*github\.event_name\s*==\s*'workflow_call'/m);
  });
});
