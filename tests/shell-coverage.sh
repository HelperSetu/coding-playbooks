#!/usr/bin/env sh
# Runs the tests that drive the POSIX shell scripts under kcov and fails when
# line coverage of scripts/ and hooks/ drops below the floor. Linux only.
# Usage: sh tests/shell-coverage.sh   (SHELL_COVERAGE_FLOOR overrides 90)
set -eu

FLOOR="${SHELL_COVERAGE_FLOOR:-90}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$(mktemp -d)"
trap 'rm -rf "$OUT"' EXIT

# A stand-in for `sh` that records coverage, one directory per run so that
# concurrent test files cannot overwrite each other.
mkdir "$OUT/runs"
cat > "$OUT/sh" <<WRAPPER
#!/bin/sh
exec kcov --bash-handle-sh-invocation --include-path="$ROOT/scripts,$ROOT/hooks,$ROOT/templates" \
  --exclude-pattern=.js,.mjs,.json,.ps1,.toml,.yml,.yaml,.ts,.md \
  "\$(mktemp -d "$OUT/runs/XXXXXXXX")" "\$@"
WRAPPER
chmod +x "$OUT/sh"

cd "$ROOT"
PLAYBOOKS_TEST_SH="$OUT/sh" node --test --test-concurrency=4 \
  tests/scanner.test.mjs tests/scanner-exceptions.test.mjs tests/install.test.mjs tests/guard-adapters.test.mjs tests/branch-name.test.mjs \
  tests/git-hooks.test.mjs

kcov --merge "$OUT/merged" "$OUT"/runs/* >/dev/null
REPORT="$(find "$OUT/merged" -name coverage.json | head -n 1)"
[ -n "$REPORT" ] || { echo "shell coverage: no report produced" >&2; exit 1; }

# The quoted program is JavaScript; the shell must not expand it.
# shellcheck disable=SC2016
FLOOR="$FLOOR" ROOT="$ROOT" node -e '
const report = JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8"));
for (const file of report.files) {
  console.log(`${file.percent_covered.padStart(6)}%  ${file.file.replace(process.env.ROOT + "/", "")}`);
}
const total = Number(report.percent_covered);
console.log(`shell line coverage: ${total}% (floor ${process.env.FLOOR}%)`);
process.exit(total >= Number(process.env.FLOOR) ? 0 : 1);
' "$REPORT"
