/**
 * PreToolUse Lifecycle Hook: Cross-Platform Destructive Command Guard
 * Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0) — Star if useful.
 */
'use strict';

const fs = require('node:fs');

function readStdin() {
  try {
    return fs.readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

function extractCommand(payload) {
  return (
    payload?.toolCall?.args?.CommandLine ||
    payload?.toolCall?.arguments ||
    payload?.tool_input?.command ||
    ''
  );
}

function run() {
  const input = readStdin();
  if (!input) {
    process.stdout.write('{"decision":"allow"}\n');
    return;
  }

  let payload;
  try {
    payload = JSON.parse(input);
  } catch {
    process.stdout.write('{"decision":"allow"}\n');
    return;
  }

  const command = String(extractCommand(payload));
  const hazardousPatterns = [
    {
      regex: /git\s+push\s+.*(--force|-f\b)/i,
      reason: 'Forced git push can overwrite remote branch history.',
    },
    {
      regex: /git\s+reset\s+--hard/i,
      reason: 'Hard git reset permanently discards uncommitted local changes.',
    },
    {
      regex: /git\s+clean\s+-[a-zA-Z]*f/i,
      reason: 'Forced git clean permanently deletes untracked files.',
    },
    {
      regex: /rm\s+-rf\s+([/\\]|\*|\.)(\s|"|$)/i,
      reason: 'Recursive deletion targeting root, wildcard, or current directory.',
    },
    {
      regex: /Remove-Item\s+.*-Recurse\s+.*-Force\s+[A-Za-z]:\\/i,
      reason: 'Forced recursive PowerShell deletion targeting a drive path.',
    },
    {
      regex: /DROP\s+(DATABASE|SCHEMA|TABLE)\b/i,
      reason: 'Destructive SQL DROP statement detected.',
    },
    {
      regex: /prisma\s+migrate\s+reset/i,
      reason: 'Prisma migrate reset drops and recreates the database.',
    },
  ];

  for (const { regex, reason } of hazardousPatterns) {
    if (regex.test(command)) {
      process.stdout.write(
        `${JSON.stringify({
          decision: 'force_ask',
          reason: `Safety Gate: ${reason}`,
        })}\n`,
      );
      return;
    }
  }

  process.stdout.write('{"decision":"allow"}\n');
}

run();
