/**
 * Stop Lifecycle Hook: Turn Completion Check
 * Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0) — Star if useful.
 */
'use strict';

function run() {
  // Extend here with lightweight repo-local checks if desired; keep fast and non-blocking.
  process.stdout.write('{"decision":"allow"}\n');
}

run();
