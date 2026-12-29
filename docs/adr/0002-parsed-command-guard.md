# 2. The command guard parses commands, and fails closed

- Status: accepted
- Date: 2026-12-28

## Context

Matching destructive commands as text missed ordinary spellings (`rm -fr /`,
`git push origin +main`) and flagged harmless ones (a `grep` for the words
`DROP TABLE`). Agents also disagree about what a hook receives, what it may
answer, and what happens when it fails.

## Decision

- Tokenize the command line, unwrap launchers and nested shells, and judge each
  program with its arguments.
- One rule set, with a small adapter per agent.
- Ask the person where the agent supports it, and deny where it cannot ask.
- Block when the request cannot be read or Node.js is missing.

## Consequences

Hooks need Node.js. The guard stops accidents, not a determined author: a command
assembled from variables, hidden in a script file or decoded at run time gets
through. Permissions and sandboxing remain the real boundary. Agent hook formats
change often, so each needs rechecking against its vendor's documentation.
