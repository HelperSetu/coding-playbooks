#!/usr/bin/env sh
# Generic public-sanitization and secret-hygiene scanner (POSIX sh).
# Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0)
#
# Usage: sanitize-scan.sh [--staged] [ROOT]
#   default    scan tracked and not-ignored files under ROOT (any directory works)
#   --staged   scan the content that is staged for commit (used by pre-commit)
#
# Exit 0 if clean, 1 on findings, 2 if the scan could not be completed.
# Matched values are never printed, so CI logs do not become a second leak.
# Keep the rules in step with sanitize-scan.ps1; the tests run both.

set -eu
LC_ALL=C
export LC_ALL

die() {
  printf 'sanitize-scan: %s\n' "$1" >&2
  exit 2
}

STAGED=0
if [ "${1:-}" = "--staged" ]; then
  STAGED=1
  shift
fi
ROOT="${1:-.}"
cd "$ROOT" 2>/dev/null || die "cannot enter directory: $ROOT"

WORK="$(mktemp -d)" || die "mktemp failed"
trap 'rm -rf "$WORK"' EXIT
CR="$(printf '\r')"

# "<name> <POSIX ERE>" per line; the expressions must also be valid .NET regex.
cat > "$WORK/rules" <<'RULES'
github-token gh[pousr]_[A-Za-z0-9_]{20,}
github-fine-grained-token github_pat_[A-Za-z0-9_]{20,}
gitlab-token gl(pat|ptt|dt|rt|cbt|soat|imt|ft|oas|agent)-[0-9A-Za-z_.-]{20,}
aws-access-key-id (A3T[A-Z0-9]|AKIA|ASIA|ABIA|ACCA)[A-Z0-9]{16}
google-api-key AIza[0-9A-Za-z_-]{35}
google-oauth-secret GOCSPX-[A-Za-z0-9_-]{20,}
google-access-token ya29\.[0-9A-Za-z_-]{30,}
anthropic-key sk-ant-[A-Za-z0-9]{2,12}-[A-Za-z0-9_-]{32,}
openai-key sk-(proj|svcacct|admin)-[A-Za-z0-9_-]{32,}
sk-api-key (^|[^A-Za-z0-9_-])sk-[A-Za-z0-9]{24,}
stripe-key (^|[^A-Za-z0-9])((sk|rk)_(live|test|prod)|pk_live)_[A-Za-z0-9]{16,}
webhook-signing-secret whsec_[A-Za-z0-9+/=]{24,}
slack-token xox[abeoprs]-[A-Za-z0-9-]{10,}
slack-app-token xapp-[0-9]-[A-Za-z0-9-]{20,}
slack-webhook hooks\.slack\.com/(services|workflows|triggers)/[A-Za-z0-9+/_-]{20,}
discord-webhook discord(app)?\.com/api/webhooks/[0-9]{16,}/[A-Za-z0-9_-]{40,}
telegram-bot-token (^|[^0-9])[0-9]{8,10}:AA[A-Za-z0-9_-]{32,}
npm-token npm_[A-Za-z0-9]{36}
pypi-token pypi-AgEIcHlwaS5vcmc[A-Za-z0-9_-]{50,}
sendgrid-key SG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}
huggingface-token (^|[^A-Za-z0-9_])hf_[A-Za-z0-9]{30,}
razorpay-live-key rzp_live_[A-Za-z0-9]{14}
dodo-payments-key dodo_(live|test)_[A-Za-z0-9._-]{16,}
twilio-api-key (^|[^A-Za-z0-9_])SK[0-9a-fA-F]{32}($|[^A-Za-z0-9_])
digitalocean-token do[opr]_v1_[a-f0-9]{64}
shopify-token shp(at|ca|pa|ss)_[a-fA-F0-9]{32}
supabase-secret (sb_secret_[A-Za-z0-9_-]{20,}|sbp_[a-f0-9]{40})
azure-storage-key AccountKey=[A-Za-z0-9+/]{80,}
openrouter-key sk-or-v1-[a-f0-9]{64}
groq-key (^|[^A-Za-z0-9_])gsk_[A-Za-z0-9]{40,}
xai-key (^|[^A-Za-z0-9_-])xai-[A-Za-z0-9]{40,}
replicate-token (^|[^A-Za-z0-9_])r8_[A-Za-z0-9]{30,}
aws-secret-access-key [Aa][Ww][Ss]_?[Ss][Ee][Cc][Rr][Ee][Tt]_?[Aa][Cc][Cc][Ee][Ss][Ss]_?[Kk][Ee][Yy]["']?[ ]*[:=][ ]*["']?[A-Za-z0-9/+]{40}
supabase-service-role-jwt eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*(InJvbGUiOiJzZXJ2aWNlX3JvbGUi|Jyb2xlIjoic2VydmljZV9yb2xlI|icm9sZSI6InNlcnZpY2Vfcm9sZS)[A-Za-z0-9_-]*\.[A-Za-z0-9_-]{20,}
private-key BEGIN [A-Z0-9 ]{0,30}PRIVATE KEY
credential-url (mongodb(\+srv)?|postgres(ql)?|mysql|mariadb|rediss?|amqps?|nats|smtps?|ftps?|https?)(\+[a-z0-9]+)?://[^/@ "'`]*:[^/@ "'`]+@[^/ "'`]+
unix-home-path /(Users|home)/[A-Za-z0-9._-]+/
windows-home-path [A-Za-z]:\\{1,2}Users\\{1,2}[A-Za-z0-9._-]+\\
secret-assignment-env ^[ ]*(export[ ]+|-[ ]+)?[A-Z0-9_]*(PASSWORD|PASSWD|PWD|SECRET|SECRET_?KEY|API_?KEY|PRIVATE_?KEY|SIGNING[-_]?KEY|ACCESS_?TOKEN|AUTH_?TOKEN|TOKEN)=["']?[^ "'`,;]{6,}
RULES

# Case-insensitive rules for source-code files (quoted literals, URL query params,
# Bearer headers); expressions must also be valid .NET regex.
cat > "$WORK/rules-i-code" <<'RULES_I_CODE'
secret-assignment-code (^|[^A-Za-z0-9_])[A-Z0-9_]*(PASSWORD|PASSWD|PWD|SECRET|SECRET_?KEY|API_?KEY|PRIVATE_?KEY|SIGNING[-_]?KEY|ACCESS_?TOKEN|AUTH_?TOKEN|TOKEN)["']?[ ]*(:=|[:=])[ ]*["'][^ "'`,;]{6,}["']
secret-assignment-url [?&](access_?token|auth_?token|api_?key|token|secret|password|passwd|pwd)=[^ "'`&;,()]{6,}
bearer-token (^|[^A-Za-z0-9_])Bearer[ ]+[A-Za-z0-9._~+/=-]{20,}
RULES_I_CODE

# Case-insensitive rules for config/env/Dockerfile/properties/YAML/shell/Markdown
# files (unquoted values allowed, including '.', '(', and '{'); must be valid .NET regex.
cat > "$WORK/rules-i-config" <<'RULES_I_CONFIG'
secret-assignment-config (^|[^A-Za-z0-9_])[A-Z0-9_]*(PASSWORD|PASSWD|PWD|SECRET|SECRET_?KEY|API_?KEY|PRIVATE_?KEY|SIGNING[-_]?KEY|ACCESS_?TOKEN|AUTH_?TOKEN|TOKEN)["']?[ ]*(:=|[:=])[ ]*["']?[^ "'`,;]{6,}
bearer-token (^|[^A-Za-z0-9_])Bearer[ ]+[A-Za-z0-9._~+/=-]{20,}
RULES_I_CONFIG

# A credential URL is accepted when the password is a placeholder or the host
# is local or reserved for documentation.
cat > "$WORK/allowed-urls" <<'ALLOWED'
:(\$[^@]*|<[^@]*>|\{[^@]*\}|%s|\*+|x{3,}|X{3,}|password|passwd|pass|pwd|secret|changeme|change-me|example|redacted|PASSWORD)@
@(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0|host\.docker\.internal|([A-Za-z0-9-]+\.)*(example\.(com|org|net)|test|invalid|localhost))([:/?#]|$)
ALLOWED

# A generic secret assignment or bearer header is accepted when its value is a
# placeholder or runtime lookup expression (matched case-insensitively).
cat > "$WORK/allowed-secrets" <<'ALLOWED_SECRETS'
((:=|[:=])[ ]*["']?|Bearer[ ]+)(\$|<|\{|%[sd]|replace[-_]|your[-_]|x{3,}|\*+|os\.|process\.env|getenv|var\.[a-z_][a-z0-9_.]*["']?$)
((:=|[:=])[ ]*["']?|Bearer[ ]+)(change[-_]?me|example|placeholder|redacted|dummy|fake|mock|sample|todo)([-_.:/ ](value|val|key|token|secret|pass|password|passwd|pwd|here|me|please|fill|in|replace|with|your|example|sample|todo|placeholder|dummy|fake|mock|redacted|only|text|string|name|id|url|uri|host|user|db|api|auth|access|signing|private|webhook|jwt|foo|bar|baz|this|set|update|change|env|config|dev|local|test|prod|staging|production|to|something|not|real))*["']?$
((:=|[:=])[ ]*["']?|Bearer[ ]+)(password|passwd|pwd|secret|token|api[-_]?key|secret[-_]?key|private[-_]?key|signing[-_]?key|access[-_]?token|auth[-_]?token|none|null|true|false|nil|undefined|string|opaque)(["']?$|[ ])
((:=|[:=])[ ]*["']?|Bearer[ ]+)x-[a-z]+(-[a-z]+)*-(token|key|secret|password)["']?$
ALLOWED_SECRETS

# Case-sensitive exceptions for constants that merely name an environment variable.
cat > "$WORK/allowed-secrets-cs" <<'ALLOWED_SECRETS_CS'
(^|[^A-Za-z0-9_])(Env|env_)[A-Za-z0-9_]*[ ]*(:=|[:=])[ ]*["'][A-Z][A-Z_]*_(TOKEN|TOKENS|KEY|SECRET|PASSWORD|PASSWD|PWD)["']$
(^|[^A-Za-z0-9_])(OLD)?PWD=["']?/(bin|boot|dev|etc|home|mnt|opt|proc|root|run|srv|sys|tmp|usr|var|app|apps|workspace|workspaces|builds|github|data|code|projects|Users|Volumes|[a-z])(/[A-Za-z0-9._-]+)+/?["']?$
ALLOWED_SECRETS_CS

# In source code only, a line that is just NAME=<lookup> (as a keyword argument
# is) passes a variable on rather than holding a secret. Each form must itself
# name a secret, and a bare name also needs a following comma or bracket. Matched
# case-sensitively: an identifier is all one case, a password often is not.
cat > "$WORK/code-lookups" <<'CODE_LOOKUPS'
^[ ]*[A-Z0-9_]+=(([a-z_][a-z0-9_]*|[A-Z_][A-Z0-9_]*)\.)+([a-z0-9_]*(password|passwd|pwd|secret|token|key)[a-z0-9_]*|[A-Z0-9_]*(PASSWORD|PASSWD|PWD|SECRET|TOKEN|KEY)[A-Z0-9_]*)(\(\))?[ ]*[]),;}]*[ ]*((#|//).*)?$
^[ ]*[A-Z0-9_]+=([a-z0-9_]*(password|passwd|pwd|secret|token|key)[a-z0-9_]*|[A-Z0-9_]*(PASSWORD|PASSWD|PWD|SECRET|TOKEN|KEY)[A-Z0-9_]*)\(\)[ ]*[]),;}]*[ ]*((#|//).*)?$
^[ ]*[A-Z0-9_]+=(([a-z_][a-z0-9_]*|[A-Z_][A-Z0-9_]*)\.)*([a-z_][a-z0-9_]*|[A-Z_][A-Z0-9_]*)(\[|\.get\()["']([a-z0-9_-]*(password|passwd|pwd|secret|token|key)[a-z0-9_-]*|[A-Z0-9_-]*(PASSWORD|PASSWD|PWD|SECRET|TOKEN|KEY)[A-Z0-9_-]*)["'](\]|\))[ ]*[]),;}]*[ ]*((#|//).*)?$
^[ ]*[A-Z0-9_]+=(([a-z]+_)+[a-z]*(password|passwd|pwd|secret|token|key)[a-z]*(_[a-z]+)*|[a-z]*(password|passwd|pwd|secret|token|key)[a-z]*(_[a-z]+)+|([A-Z]+_)+[A-Z]*(PASSWORD|PASSWD|PWD|SECRET|TOKEN|KEY)[A-Z]*(_[A-Z]+)*|[A-Z]*(PASSWORD|PASSWD|PWD|SECRET|TOKEN|KEY)[A-Z]*(_[A-Z]+)+)[ ]*[]),;}]+[ ]*((#|//).*)?$
CODE_LOOKUPS

# Extra rules from the scanned repository and from the environment.
if [ -f .sanitize-patterns ]; then
  while IFS= read -r line || [ -n "$line" ]; do
    line="${line%"$CR"}"
    # Blank lines and comments, indented or not.
    case "${line#"${line%%[![:space:]]*}"}" in
      "" | "#"*) continue ;;
    esac
    printf 'custom %s\n' "$line" >> "$WORK/rules"
  done < .sanitize-patterns
fi
if [ -n "${SANITIZE_EXTRA_PATTERNS:-}" ]; then
  # Commas separate patterns, except inside a {m,n} quantifier.
  printf '%s\n' "$SANITIZE_EXTRA_PATTERNS" |
    sed -E 's/[{]([0-9]*),([0-9]*)[}]/{\1;COMMA;\2}/g' |
    tr ',' '\n' |
    sed -e 's/;COMMA;/,/g' -e "s/$CR\$//" -e '/^[[:space:]]*$/d' -e 's/^/custom /' >> "$WORK/rules"
fi

# GNU grep reads \d as a plain d, and .NET has no [[:digit:]].
# A doubled backslash is a literal one, so it is removed before looking.
if grep '^custom ' "$WORK/rules" | sed 's/\\\\//g' | grep -qE '\\[dD]|\[:[a-z]+:\]'; then
  die 'custom patterns must work in both POSIX ERE and .NET regex: write [0-9], not \d or [[:digit:]]'
fi

sed 's/^[^ ]* //' "$WORK/rules" > "$WORK/all"
sed 's/^[^ ]* //' "$WORK/rules-i-code" > "$WORK/all-i-code"
sed 's/^[^ ]* //' "$WORK/rules-i-config" > "$WORK/all-i-config"
rc=0
printf 'probe\n' | grep -E -f "$WORK/all" >/dev/null 2>&1 || rc=$?
[ "$rc" -le 1 ] || die "invalid regular expression in custom patterns"

IN_GIT=0
if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  IN_GIT=1
fi

if [ "$STAGED" -eq 1 ]; then
  [ "$IN_GIT" -eq 1 ] || die "--staged needs a git work tree"
  git -c core.quotepath=off diff --cached --relative --name-only --no-renames --diff-filter=d \
    > "$WORK/files" || die "git diff failed"
elif [ "$IN_GIT" -eq 1 ]; then
  git -c core.quotepath=off ls-files --cached --others --exclude-standard \
    > "$WORK/files" || die "git ls-files failed"
else
  find . \( -type f -o -type l \) ! -path '*/.git/*' | sed 's|^\./||' > "$WORK/files" ||
    die "find failed"
fi

is_ignored() {
  [ -f .sanitizeignore ] || return 1
  while IFS= read -r glob || [ -n "$glob" ]; do
    glob="${glob%"$CR"}"
    case "$glob" in
      "" | "#"*) continue ;;
    esac
    # shellcheck disable=SC2254 # the glob is meant to be expanded as a pattern
    case "$1" in
      $glob) return 0 ;;
    esac
  done < .sanitizeignore
  return 1
}

# Writes the text to scan into $WORK/content. NUL bytes are dropped so that
# UTF-16 and binary files are searched instead of silently skipped.
load() {
  if [ "$STAGED" -eq 1 ]; then
    [ "$(git cat-file -t ":./$1" 2>/dev/null)" = blob ] || return 1
    git cat-file blob ":./$1" > "$WORK/raw" || die "cannot read staged file: $1"
    tr -d '\000' < "$WORK/raw" > "$WORK/content" || die "cannot read file: $1"
  elif [ -L "$1" ]; then
    readlink "./$1" > "$WORK/content" || die "cannot read link: $1"
  elif [ -f "$1" ]; then
    tr -d '\000' < "./$1" > "$WORK/content" || die "cannot read file: $1"
  else
    return 1
  fi
}

is_code_file() {
  case "$1" in
    *.go | *.js | *.jsx | *.mjs | *.cjs | *.ts | *.tsx | *.mts | *.cts | \
    *.py | *.pyi | *.java | *.kt | *.kts | *.scala | *.rs | *.c | *.h | \
    *.cc | *.cpp | *.hpp | *.cs | *.rb | *.php | *.swift | *.dart | \
    *.ex | *.exs | *.erl | *.lua | *.r | *.sql | *.vue | *.svelte | *.astro | \
    *.GO | *.JS | *.JSX | *.MJS | *.CJS | *.TS | *.TSX | *.MTS | *.CTS | \
    *.PY | *.PYI | *.JAVA | *.KT | *.KTS | *.SCALA | *.RS | *.C | *.H | \
    *.CC | *.CPP | *.HPP | *.CS | *.RB | *.PHP | *.SWIFT | *.DART | \
    *.EX | *.EXS | *.ERL | *.LUA | *.R | *.SQL | *.VUE | *.SVELTE | *.ASTRO)
      return 0 ;;
  esac
  return 1
}

# Matching lines of every file are collected first, so that attributing them to
# rules costs one grep per rule instead of one per rule per file.
: > "$WORK/where"
: > "$WORK/lines"
: > "$WORK/where-code"
: > "$WORK/lines-code"
: > "$WORK/where-config"
: > "$WORK/lines-config"
collect() {
  rc=0
  grep -naE -f "$WORK/all" "$WORK/content" > "$WORK/hits" || rc=$?
  [ "$rc" -le 1 ] || die "grep failed on: $1"
  while IFS= read -r hit || [ -n "$hit" ]; do
    text="${hit#*:}"
    case "$text" in
      *sanitize:allow*) continue ;;
    esac
    printf '%s:%s\n' "$1" "${hit%%:*}" >> "$WORK/where"
    printf '%s\n' "$text" >> "$WORK/lines"
  done < "$WORK/hits"

  if is_code_file "$1"; then
    ci_pat="$WORK/all-i-code"
    ci_where="$WORK/where-code"
    ci_lines="$WORK/lines-code"
  else
    ci_pat="$WORK/all-i-config"
    ci_where="$WORK/where-config"
    ci_lines="$WORK/lines-config"
  fi
  rc=0
  grep -naEi -f "$ci_pat" "$WORK/content" > "$WORK/hits" || rc=$?
  [ "$rc" -le 1 ] || die "grep failed on: $1"
  while IFS= read -r hit || [ -n "$hit" ]; do
    text="${hit#*:}"
    case "$text" in
      *sanitize:allow*) continue ;;
    esac
    printf '%s:%s\n' "$1" "${hit%%:*}" >> "$ci_where"
    printf '%s\n' "$text" >> "$ci_lines"
  done < "$WORK/hits"
}

COUNT=0
SKIPPED=0
while IFS= read -r file || [ -n "$file" ]; do
  case "$file" in
    '"'*) die "cannot scan a file name with control characters: $file" ;;
  esac
  if is_ignored "$file"; then
    SKIPPED=$((SKIPPED + 1))
    continue
  fi
  load "$file" || continue
  COUNT=$((COUNT + 1))

  case "${file##*/}" in
    .env.example | .env.template | .env.sample | *.env.example | *.env.template | *.env.sample | example.env | template.env | sample.env) ;;
    .env | .env.* | *.env | *.env.*)
      printf '[FAIL] Committed env file detected: %s\n' "$file"
      : > "$WORK/failed"
      ;;
  esac

  collect "$file"
done < "$WORK/files"

if [ "$SKIPPED" -gt 0 ]; then
  printf '%s file(s) skipped by .sanitizeignore.\n' "$SKIPPED"
fi
# A clean result for a tree nothing was read from would be a false pass, as with
# an ignored directory or an ignore list that matches everything.
if [ "$STAGED" -eq 0 ] && [ "$COUNT" -eq 0 ] &&
  [ -n "$(find . -name .git -prune -o \( -type f -o -type l \) -print | head -n 1)" ]; then
  die "no files were scanned, although the directory is not empty"
fi

: > "$WORK/findings"
for mode in cs ci-code ci-config; do
  case "$mode" in
    cs)        rfile="$WORK/rules";          lfile="$WORK/lines";        wfile="$WORK/where" ;;
    ci-code)   rfile="$WORK/rules-i-code";   lfile="$WORK/lines-code";   wfile="$WORK/where-code" ;;
    ci-config) rfile="$WORK/rules-i-config"; lfile="$WORK/lines-config"; wfile="$WORK/where-config" ;;
  esac
  [ -s "$lfile" ] || continue
  while read -r name regex; do
    rc=0
    if [ "$mode" = cs ]; then
      grep -naE -e "$regex" "$lfile" > "$WORK/hits" || rc=$?
    else
      grep -naEi -e "$regex" "$lfile" > "$WORK/hits" || rc=$?
    fi
    [ "$rc" -le 1 ] || die "grep failed for rule: $name"
    display="$name"
    case "$name" in
      secret-assignment-*) display="secret-assignment" ;;
    esac
    while IFS= read -r hit; do
      # The CR of a CRLF file would defeat the end anchors of the exceptions.
      text="${hit#*:}"
      text="${text%"$CR"}"
      where="$(sed -n "${hit%%:*}p" "$wfile")"
      if [ "$name" = secret-assignment-env ] && is_code_file "${where%:*}"; then
        printf '%s\n' "$text" | grep -qaE -f "$WORK/code-lookups" && continue
      fi
      if [ "$name" = credential-url ]; then
        printf '%s\n' "$text" | grep -aoE -e "$regex" |
          grep -qavE -f "$WORK/allowed-urls" || continue
      elif [ "$display" = secret-assignment ] || [ "$name" = bearer-token ]; then
        matches="$(printf '%s\n' "$text" | grep -aoEi -e "$regex" || true)"
        [ -n "$matches" ] || continue
        printf '%s\n' "$matches" | grep -aviE -f "$WORK/allowed-secrets" |
          grep -qavE -f "$WORK/allowed-secrets-cs" || continue
      fi
      printf '[FAIL] %s: %s\n' "$where" "$display" >> "$WORK/findings"
    done < "$WORK/hits"
  done < "$rfile"
done

if [ -s "$WORK/findings" ]; then
  sort -u "$WORK/findings"
  : > "$WORK/failed"
fi

if [ -e "$WORK/failed" ]; then
  printf '\nSanitization check failed. Remove or parameterize flagged entries.\n'
  exit 1
fi

printf 'Sanitization check passed (%s files).\n' "$COUNT"
