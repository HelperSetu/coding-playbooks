#!/usr/bin/env sh
# Generic public-sanitization and secret-hygiene scanner (POSIX sh).
# Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0) — Star if useful.
# Exit 0 if clean, 1 if potential secrets, local paths, or forbidden patterns are found.

set -eu

ROOT="${1:-.}"
cd "$ROOT"

FAIL=0
TMP_LIST="$(mktemp)"
TMP_PATTERNS="$(mktemp)"
trap 'rm -f "$TMP_LIST" "$TMP_PATTERNS"' EXIT

# Collect files to inspect (tracked files if inside a git repo, otherwise regular files).
if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  git ls-files > "$TMP_LIST"
else
  find . -type f ! -path '*/.git/*' | sed 's|^\./||' > "$TMP_LIST"
fi

# Build pattern file dynamically so this script does not trigger its own rules.
{
  printf '%s\n' "gh[pous]_[A-Za-z0-9_]{20,}"
  printf '%s\n' "github_pat_[A-Za-z0-9_]{20,}"
  printf '%s\n' "AKIA[0-9A-Z]{16}"
  printf '%s\n' "AIza[0-9A-Za-z_-]{35}"
  printf '%s\n' "sk-[A-Za-z0-9]{24,}"
  printf '%s\n' "BEGIN (RSA |EC |DSA |OPENSSH )?PRIVATE KEY"
  printf '%s\n' "/(Users|home)/[A-Za-z0-9._-]+/"
  printf '%s\n' "[A-Za-z]:\\\\Users\\\\[A-Za-z0-9._-]+\\\\"
} > "$TMP_PATTERNS"

if [ -f ".sanitize-patterns" ]; then
  grep -v '^[[:space:]]*#' ".sanitize-patterns" | grep -v '^[[:space:]]*$' >> "$TMP_PATTERNS" || true
fi

if [ -n "${SANITIZE_EXTRA_PATTERNS:-}" ]; then
  printf '%s\n' "$SANITIZE_EXTRA_PATTERNS" | tr ',' '\n' | grep -v '^[[:space:]]*$' >> "$TMP_PATTERNS" || true
fi

is_ignored() {
  f="$1"
  case "$f" in
    scripts/sanitize-scan.sh|scripts/sanitize-scan.ps1|hooks/git/pre-commit)
      return 0
      ;;
  esac
  if [ -f ".sanitizeignore" ]; then
    while IFS= read -r pat || [ -n "$pat" ]; do
      case "$pat" in
        ""|\#*) continue ;;
      esac
      case "$f" in
        $pat) return 0 ;;
      esac
    done < ".sanitizeignore"
  fi
  return 1
}

while IFS= read -r file || [ -n "$file" ]; do
  [ -f "$file" ] || continue
  if is_ignored "$file"; then
    continue
  fi

  # Check for committed .env files (allow example/template/sample).
  base="$(basename "$file")"
  case "$base" in
    .env|.env.*)
      case "$base" in
        .env.example|.env.template|.env.sample) ;;
        *)
          printf '[FAIL] Committed env file detected: %s\n' "$file"
          FAIL=1
          ;;
      esac
      ;;
  esac

  # Skip binary files using grep -I check.
  if grep -nEI -f "$TMP_PATTERNS" "$file" >/dev/null 2>&1; then
    printf '[FAIL] Sensitive or local-only pattern in: %s\n' "$file"
    grep -nEI -f "$TMP_PATTERNS" "$file" | sed 's/^/  /'
    FAIL=1
  fi
done < "$TMP_LIST"

if [ "$FAIL" -ne 0 ]; then
  printf '\nSanitization check failed. Remove or parameterize flagged entries.\n'
  exit 1
fi

printf 'Sanitization check passed.\n'
