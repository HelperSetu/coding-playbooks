/**
 * PreToolUse Lifecycle Hook: Cross-Platform Destructive Command Guard
 * Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0)
 *
 * Usage: node pre-tool-safety.js [--format=antigravity|claude-code|codex|cursor|gemini]
 *
 * A safety net that catches common mistakes — not a sandbox, and it will not
 * stop a determined agent (a command built from variables, hidden in a script,
 * or decoded at run time will get through).
 */
'use strict';

const fs = require('node:fs');
const { evaluate } = require('./guard/evaluate.js');
const { ADAPTERS, readCommand } = require('./guard/adapters.js');

/** Returns why the call needs confirmation, or null. Anything unclear asks. */
function reasonFor(input) {
  try {
    const request = readCommand(JSON.parse(input));
    if (request.unreadable) return 'The hook payload did not contain a readable command.';
    return evaluate(request.command);
  } catch {
    return 'The safety hook could not inspect this command.';
  }
}

function run() {
  const flag = process.argv.find((arg) => arg.startsWith('--format='));
  const format = flag ? flag.slice('--format='.length) : 'antigravity';
  if (!Object.hasOwn(ADAPTERS, format)) {
    process.stderr.write(`Safety Gate: unknown --format "${format}".\n`);
    process.exitCode = 2; // blocks in agents that honour exit codes
    return;
  }

  let input = '';
  try {
    input = fs.readFileSync(0, 'utf8');
  } catch {
    // An unreadable stdin is handled like any other unreadable payload.
  }

  const reason = reasonFor(input);
  const adapter = ADAPTERS[format];
  const result = reason ? adapter.ask(`Safety Gate: ${reason}`) : adapter.allow;
  if (result) process.stdout.write(`${JSON.stringify(result)}\n`);
}

run();
