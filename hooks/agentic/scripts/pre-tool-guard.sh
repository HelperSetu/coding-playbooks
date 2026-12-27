#!/usr/bin/env sh
# PreToolUse guard launcher for shells. The rules live in pre-tool-safety.js so
# that there is one implementation; this needs Node.js on PATH.
# Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0) — Star if useful.
# Usage: pre-tool-guard.sh [--format=<agent>]   (payload on stdin)

set -eu

NODE="${PLAYBOOKS_NODE:-node}"
SCRIPT="$(dirname "$0")/pre-tool-safety.js"

if command -v "$NODE" >/dev/null 2>&1 && [ -f "$SCRIPT" ]; then
  exec "$NODE" "$SCRIPT" "$@"
fi

# Fail closed: without the rules nothing can be judged safe.
case "${1:-}" in
  "" | --format=antigravity)
    printf '{"decision":"force_ask","reason":"Safety Gate: node or pre-tool-safety.js is missing."}\n'
    ;;
  *)
    printf 'Safety Gate: node or pre-tool-safety.js is missing.\n' >&2
    exit 2
    ;;
esac
