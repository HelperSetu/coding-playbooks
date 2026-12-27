/**
 * The input and output contract of each supported coding agent.
 * Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0) — Star if useful.
 */
'use strict';

const claudeStyle = (permissionDecision, reason) => ({
  hookSpecificOutput: {
    hookEventName: 'PreToolUse',
    permissionDecision,
    permissionDecisionReason: reason,
  },
});

const CANNOT_PROMPT = ' This agent cannot prompt from a hook, so run it yourself if intended.';

/**
 * `allow` is what to print when nothing is wrong. An empty result leaves the
 * agent's own permission flow untouched.
 */
const ADAPTERS = {
  antigravity: {
    allow: { decision: 'allow' },
    ask: (reason) => ({ decision: 'force_ask', reason }),
  },
  'claude-code': { allow: null, ask: (reason) => claudeStyle('ask', reason) },
  codex: { allow: null, ask: (reason) => claudeStyle('deny', reason + CANNOT_PROMPT) },
  cursor: {
    allow: { permission: 'allow' },
    ask: (reason) => ({ permission: 'ask', user_message: reason, agent_message: reason }),
  },
  gemini: { allow: null, ask: (reason) => ({ decision: 'deny', reason: reason + CANNOT_PROMPT }) },
};

const SHELL_TOOLS = new Set(['bash', 'powershell', 'shell', 'run_command', 'run_shell_command']);

/** Keeps each element of an argument array one word, so `bash -lc "…"` stays whole. */
const quoted = (part) => /^[\w./:=@%+-]+$/.test(part) ? part : `'${String(part).replaceAll("'", "'\\''")}'`;

/** @returns {{command: string} | {unreadable: true}} */
function readCommand(payload) {
  if (payload === null || typeof payload !== 'object') return { unreadable: true };
  const value =
    payload.toolCall?.args?.CommandLine ??
    payload.tool_input?.command ??
    payload.command ??
    payload.toolCall?.arguments;
  if (value === undefined || value === null) {
    const tool = String(payload.tool_name ?? payload.toolCall?.name ?? '').toLowerCase();
    return SHELL_TOOLS.has(tool) ? { unreadable: true } : { command: '' };
  }
  if (typeof value === 'string') return { command: value };
  return { command: Array.isArray(value) ? value.map(quoted).join(' ') : JSON.stringify(value) };
}

module.exports = { ADAPTERS, readCommand };
