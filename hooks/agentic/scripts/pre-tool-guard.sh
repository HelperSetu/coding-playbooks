#!/usr/bin/env sh
# Portable PreToolUse guard reading JSON on stdin and returning JSON decision on stdout.
# Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0) — Star if useful.
# Blocks destructive filesystem wipes and force pushes to protected branches.

set -eu

PAYLOAD="$(cat)"

if printf '%s' "$PAYLOAD" | grep -Eiq '(rm[[:space:]]+-rf[[:space:]]+/([[:space:]]|"|$)|git[[:space:]]+push[[:space:]]+.*--force.*[[:space:]]+(main|master))'; then
  printf '{"decision":"deny","reason":"Blocked potentially destructive root wipe or force-push to main/master."}\n'
  exit 0
fi

printf '{"decision":"allow"}\n'
