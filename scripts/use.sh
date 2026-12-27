#!/usr/bin/env sh
# Selective remote URI fetcher/installer for coding-playbooks (POSIX sh).
# Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0) — Star if useful.
# Usage:
#   use.sh [--repo OWNER/REPO] [--ref REF] --list
#   use.sh [--repo OWNER/REPO] [--ref REF] [--target-dir DIR] [--force] [--print] <kind> <id>
#
# Every file of an entry is downloaded before anything is written, and existing
# files that differ are left alone unless --force is given.

set -eu

REPO="HelperSetu/coding-playbooks"
REF="main"
BASE_URL=""
TARGET_DIR=""
PRINT_ONLY=0
LIST_ONLY=0
FORCE=0

usage() {
  cat <<'EOF'
Usage:
  use.sh [--repo OWNER/REPO] [--ref REF] --list
  use.sh [--repo OWNER/REPO] [--ref REF] [--target-dir DIR] [--force] [--print] <kind> <id>

Options:
  --repo OWNER/REPO   Source GitHub repository (default: HelperSetu/coding-playbooks)
  --ref REF           Git branch, tag, or commit SHA (default: main)
  --base-url URL      Fetch from a mirror instead of raw.githubusercontent.com
  --target-dir DIR    Override default installation directory
  --force             Overwrite existing files that differ
  --print             Print fetched file contents to stdout instead of writing files
  --list              List all available catalog entries
  -h, --help          Show this help
EOF
}

die() {
  printf 'use.sh: %s\n' "$1" >&2
  exit 1
}

KIND=""
ID=""
positional() {
  if [ -z "$KIND" ]; then
    KIND="$1"
  elif [ -z "$ID" ]; then
    ID="$1"
  else
    die "unexpected argument: $1"
  fi
}

while [ $# -gt 0 ]; do
  case "$1" in
    --repo)
      REPO="${2:?missing value for --repo}"
      shift 2
      ;;
    --ref)
      REF="${2:?missing value for --ref}"
      shift 2
      ;;
    --base-url)
      BASE_URL="${2:?missing value for --base-url}"
      shift 2
      ;;
    --target-dir)
      TARGET_DIR="${2:?missing value for --target-dir}"
      shift 2
      ;;
    --force)
      FORCE=1
      shift
      ;;
    --print)
      PRINT_ONLY=1
      shift
      ;;
    --list)
      LIST_ONLY=1
      shift
      ;;
    -h | --help)
      usage
      exit 0
      ;;
    --)
      shift
      while [ $# -gt 0 ]; do
        positional "$1"
        shift
      done
      ;;
    -*)
      printf 'Unknown option: %s\n' "$1" >&2
      usage >&2
      exit 1
      ;;
    *)
      positional "$1"
      shift
      ;;
  esac
done

fetch_url() {
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL "$1"
  elif command -v wget >/dev/null 2>&1; then
    wget -qO- "$1"
  else
    die "curl or wget is required"
  fi
}

# The catalog is remote input: its paths must stay inside the destination.
safe_relative() {
  case "$1" in
    "" | /* | "~"* | *\\* | *:* | .. | ../* | */.. | */../*) return 1 ;;
  esac
  return 0
}

# Found before anything is written, so that an install is never left half done.
check_writable() {
  [ ! -d "$1" ] || die "a directory is in the way: $1; nothing was written"
  parent="$(dirname "$1")"
  while [ "$parent" != . ] && [ "$parent" != / ] && [ "$parent" != "$(dirname "$parent")" ]; do
    if [ -e "$parent" ] && [ ! -d "$parent" ]; then
      die "not a directory: $parent; nothing was written"
    fi
    parent="$(dirname "$parent")"
  done
}

RAW_BASE="${BASE_URL:-https://raw.githubusercontent.com/$REPO/$REF}"
CATALOG="$(fetch_url "$RAW_BASE/catalog.tsv")" || die "cannot fetch $RAW_BASE/catalog.tsv"

if [ "$LIST_ONLY" -eq 1 ]; then
  printf '%s\n' "$CATALOG" | awk -F '\t' '!/^#/ && NF >= 6 { printf "%-10s %-26s %-34s %s\n", $1, $2, $3, $6 }'
  exit 0
fi

if [ -z "$ID" ]; then
  usage >&2
  exit 1
fi

ENTRY="$(printf '%s\n' "$CATALOG" | awk -F '\t' -v k="$KIND" -v i="$ID" '!/^#/ && $1 == k && $2 == i { print $0; exit }')"
[ -n "$ENTRY" ] || die "catalog entry not found: kind=$KIND id=$ID (repo=$REPO ref=$REF)"

field() { printf '%s' "$ENTRY" | awk -F '\t' -v n="$1" '{ print $n }'; }
DEFAULT_TARGET="$(field 3)"
BASE_PREFIX="$(field 4)"
FILES_CSV="$(field 5)"

if [ -n "$TARGET_DIR" ]; then
  DEST_ROOT="$TARGET_DIR"
else
  [ "$DEFAULT_TARGET" = . ] || safe_relative "$DEFAULT_TARGET" ||
    die "unsafe target in catalog: $DEFAULT_TARGET"
  DEST_ROOT="$DEFAULT_TARGET"
  # Honour worktrees and core.hooksPath.
  if [ "$DEST_ROOT" = .git/hooks ]; then
    DEST_ROOT="$(git rev-parse --git-path hooks 2>/dev/null)" || die "not inside a git repository"
  fi
fi

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

# Pass 1: fetch everything and note conflicts. Nothing is written yet.
: > "$WORK/plan"
: > "$WORK/conflicts"
COUNT=0
set -f
OLD_IFS="$IFS"
IFS=','
for spec in $FILES_CSV; do
  IFS="$OLD_IFS"
  src="${spec%%:*}"
  case "$spec" in
    *:*) rel="${spec#*:}" ;;
    *) rel="${src#"$BASE_PREFIX"}" ;;
  esac
  safe_relative "$src" || die "unsafe source path in catalog: $src"
  safe_relative "$rel" || die "unsafe destination path in catalog: $rel"
  COUNT=$((COUNT + 1))
  fetch_url "$RAW_BASE/$src" > "$WORK/$COUNT" || die "download failed: $RAW_BASE/$src"

  out="$DEST_ROOT/$rel"
  [ "$PRINT_ONLY" -eq 1 ] || check_writable "$out"
  if [ "$PRINT_ONLY" -eq 0 ] && [ -e "$out" ] && ! cmp -s "$WORK/$COUNT" "$out"; then
    printf '  %s\n' "$out" >> "$WORK/conflicts"
  fi
  printf '%s\t%s\t%s\n' "$COUNT" "$src" "$out" >> "$WORK/plan"
  IFS=','
done
IFS="$OLD_IFS"
set +f

if [ "$FORCE" -eq 0 ] && [ -s "$WORK/conflicts" ]; then
  printf 'use.sh: these files already exist and differ; nothing was written:\n' >&2
  cat "$WORK/conflicts" >&2
  printf 'Re-run with --force to overwrite, or --print to merge by hand.\n' >&2
  exit 1
fi

# Pass 2: write.
TAB="$(printf '\t')"
while IFS="$TAB" read -r n src out; do
  if [ "$PRINT_ONLY" -eq 1 ]; then
    printf '=== %s ===\n' "$RAW_BASE/$src"
    cat "$WORK/$n"
    printf '\n'
    continue
  fi
  mkdir -p "$(dirname "$out")"
  cp "$WORK/$n" "$out"
  case "$src" in
    *.sh | *.py | hooks/git/* | templates/husky-pre-commit)
      chmod +x "$out" 2>/dev/null || true
      ;;
  esac
  printf 'Installed %s -> %s\n' "$src" "$out"
done < "$WORK/plan"
