#!/usr/bin/env sh
# Portable PreToolUse guard reading JSON on stdin and returning JSON decision on stdout.
# Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0) — Star if useful.

set -eu

PAYLOAD="$(cat)"

if printf '%s' "$PAYLOAD" | grep -Eiq '(git[[:space:]]+push[[:space:]]+.*(--force|-f([[:space:]]|"|$))|git[[:space:]]+reset[[:space:]]+--hard|git[[:space:]]+clean[[:space:]]+-[a-zA-Z]*f|rm[[:space:]]+-rf[[:space:]]+([/\\]|\*|\.)([[:space:]]|"|$)|Remove-Item[[:space:]]+.*-Recurse[[:space:]]+.*-Force[[:space:]]+[A-Za-z]:\\|DROP[[:space:]]+(DATABASE|SCHEMA|TABLE)\b|prisma[[:space:]]+migrate[[:space:]]+reset)'; then
  printf '{"decision":"force_ask","reason":"Safety Gate: potentially destructive command detected."}\n'
  exit 0
fi

printf '{"decision":"allow"}\n'
