#!/usr/bin/env sh
# Selective remote URI fetcher/installer for coding-playbooks (zero-dependency POSIX sh).
# Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0) — Star if useful.
# Usage:
#   use.sh [--repo OWNER/REPO] [--ref REF] --list
#   use.sh [--repo OWNER/REPO] [--ref REF] [--target-dir DIR] [--print] <kind> <id>

set -eu

REPO="HelperSetu/coding-playbooks"
REF="main"
TARGET_DIR=""
PRINT_ONLY=0
LIST_ONLY=0

usage() {
  cat <<'EOF'
Usage:
  use.sh [--repo OWNER/REPO] [--ref REF] --list
  use.sh [--repo OWNER/REPO] [--ref REF] [--target-dir DIR] [--print] <kind> <id>

Options:
  --repo OWNER/REPO   Source GitHub repository (default: HelperSetu/coding-playbooks)
  --ref REF           Git branch, tag, or commit SHA (default: main)
  --target-dir DIR    Override default installation directory
  --print             Print fetched file contents to stdout instead of writing files
  --list              List all available catalog entries
  -h, --help          Show this help
EOF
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
    --target-dir)
      TARGET_DIR="${2:?missing value for --target-dir}"
      shift 2
      ;;
    --print)
      PRINT_ONLY=1
      shift
      ;;
    --list)
      LIST_ONLY=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    --)
      shift
      break
      ;;
    -*)
      printf 'Unknown option: %s\n' "$1" >&2
      usage >&2
      exit 1
      ;;
    *)
      break
      ;;
  esac
done

fetch_url() {
  url="$1"
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL "$url"
  elif command -v wget >/dev/null 2>&1; then
    wget -qO- "$url"
  else
    printf 'Error: curl or wget is required.\n' >&2
    exit 1
  fi
}

RAW_BASE="https://raw.githubusercontent.com/$REPO/$REF"
CATALOG="$(fetch_url "$RAW_BASE/catalog.tsv")"

if [ "$LIST_ONLY" -eq 1 ]; then
  printf '%s\n' "$CATALOG" | awk -F '\t' '!/^#/ && NF >= 6 { printf "%-10s %-24s %-34s %s\n", $1, $2, $3, $6 }'
  exit 0
fi

if [ $# -lt 2 ]; then
  usage >&2
  exit 1
fi

KIND="$1"
ID="$2"

ENTRY="$(printf '%s\n' "$CATALOG" | awk -F '\t' -v k="$KIND" -v i="$ID" '!/^#/ && $1 == k && $2 == i { print $0; exit }')"
if [ -z "$ENTRY" ]; then
  printf 'Catalog entry not found: kind=%s id=%s (repo=%s ref=%s)\n' "$KIND" "$ID" "$REPO" "$REF" >&2
  exit 1
fi

DEFAULT_TARGET="$(printf '%s' "$ENTRY" | awk -F '\t' '{ print $3 }')"
BASE_PREFIX="$(printf '%s' "$ENTRY" | awk -F '\t' '{ print $4 }')"
FILES_CSV="$(printf '%s' "$ENTRY" | awk -F '\t' '{ print $5 }')"
DEST_ROOT="${TARGET_DIR:-$DEFAULT_TARGET}"

OLD_IFS="$IFS"
IFS=','
for src in $FILES_CSV; do
  IFS="$OLD_IFS"
  rel="${src#$BASE_PREFIX}"
  url="$RAW_BASE/$src"
  if [ "$PRINT_ONLY" -eq 1 ]; then
    printf '=== %s ===\n' "$url"
    fetch_url "$url"
    printf '\n'
  else
    out="$DEST_ROOT/$rel"
    out_dir="$(dirname "$out")"
    mkdir -p "$out_dir"
    fetch_url "$url" > "$out"
    case "$src" in
      *.sh|*.py|hooks/git/*|templates/husky-pre-commit)
        chmod +x "$out" 2>/dev/null || true
        ;;
    esac
    printf 'Installed %s -> %s\n' "$src" "$out"
  fi
  IFS=','
done
IFS="$OLD_IFS"
