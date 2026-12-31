# Architecture

This document describes the components, data flow, trust boundaries, and failure
modes of `coding-playbooks` (`v0.2.0` plus unreleased branch changes).

## 1. Components

| Component | Location | Responsibility | Runtime Requirement |
| :--- | :--- | :--- | :--- |
| **Catalog (source of truth)** | [catalog.json](../catalog.json) | Declares all 47 published items (`kind`, `id`, `defaultTarget`, `basePrefix`, `files`, `rawUrl`, `tags`, `description`). | None (data) |
| **Catalog generator & checker** | [scripts/catalog.mjs](../scripts/catalog.mjs) | Generates [catalog.tsv](../catalog.tsv) and `rawUrl` fields (`--write`); validates parity, safe paths, links, raw URLs, pinned versions, and counts (`--check`). | Node.js >= 22 (repo dev only) |
| **Remote installers** | [scripts/use.sh](../scripts/use.sh), [scripts/use.ps1](../scripts/use.ps1) | Fetch catalog entries by URI over HTTPS (or `--base-url` / `-BaseUrl`), stage downloads before writing, guard against overwrites and unsafe paths. | POSIX `sh` + `curl`/`wget`, or PowerShell |
| **Sanitization scanners** | [scripts/sanitize-scan.sh](../scripts/sanitize-scan.sh), [scripts/sanitize-scan.ps1](../scripts/sanitize-scan.ps1) | Scan working tree (tracked + untracked non-ignored) or `--staged` / `-Staged` blobs for credentials, `.env` files, and local paths. | POSIX `sh` + `grep`/`sed`/`tr`, or PowerShell |
| **Git hooks** | [hooks/git/](../hooks/git) | `pre-commit` (invokes adjacent `sanitize-scan.sh --staged`), `commit-msg` (subject length check), `branch-name` (installed as `pre-push`, plus `check-branch-name.mjs`). | POSIX `sh` (+ Node.js for `.mjs` helper) |
| **Agentic safety guard** | [hooks/agentic/scripts/pre-tool-safety.js](../hooks/agentic/scripts/pre-tool-safety.js) + `guard/*.js` | Parses shell commands and evaluates destructive `git`, filesystem/disk, database, container, and infrastructure rules across 5 agent protocols. | Node.js (`sh`/`ps1` files are launchers only) |
| **Agentic formatter** | [hooks/agentic/scripts/post-tool-format.js](../hooks/agentic/scripts/post-tool-format.js) | Best-effort formatting using system tools resolved strictly from absolute non-CWD `PATH` entries (`ruff`, `gofmt`, `dart`), plus local `prettier` only when opted in via `PLAYBOOKS_TRUSTED_REPOS`; never downloads anything. | Node.js |
| **Dependency auditor** | [audit_dependencies.py](../skills/safe-dependency-upgrade/scripts/audit_dependencies.py) + `dep_collect.py`, `dep_registry.py` | Discovers `package.json` / `pyproject.toml` and lockfiles, queries official npm and PyPI JSON APIs, reports upgrades and anomalies. | Python 3.11+ (stdlib only) |
| **Reusable CI workflow** | [.github/workflows/sanitize.yml](../.github/workflows/sanitize.yml) | Callable `workflow_call` gate running the scanner (and gitleaks when enabled) on caller repositories. | GitHub Actions |
| **Published content** | `agents/`, `rules/`, `skills/`, `templates/`, `workflows/` | Markdown playbooks, stack bundles, and starter config templates. | None |

Consumers need **no npm or Python dependencies** from this repository. The root
`package.json` and `tests/requirements-ci.txt` are strictly for repository
development and CI.

---

## 2. Data Flow: Catalog to Installers

```mermaid
flowchart LR
    Src["Published files (agents, hooks, rules, skills, templates, workflows)"]
    CatJson["catalog.json (source of truth)"]
    Gen["scripts/catalog.mjs --write"]
    CatTsv["catalog.tsv (generated)"]
    RawUrls["rawUrl fields pinned to vX.Y.Z"]
    Check["scripts/catalog.mjs --check (CI)"]
    UseSh["scripts/use.sh (reads catalog.tsv)"]
    UsePs["scripts/use.ps1 (reads catalog.json)"]
    Stage["Temp staging dir (all files fetched first)"]
    Target["Consumer repository (conflict check + write)"]

    Src --> CatJson
    CatJson --> Gen
    Gen --> CatTsv
    Gen --> RawUrls
    CatJson --> Check
    CatTsv --> Check
    Src --> Check
    CatTsv --> UseSh
    CatJson --> UsePs
    UseSh --> Stage
    UsePs --> Stage
    Stage --> Target
```

1. **Authoring & generation**: Contributors update published files and
   `catalog.json`, then run `node scripts/catalog.mjs --write` to regenerate
   `catalog.tsv` and every entry's `rawUrl`.
2. **Validation**: `node scripts/catalog.mjs --check` ensures every file under
   the published directories is cataloged, every `src:dest` mapping stays safe
   and exists, `plugin.json` matches `catalog.json`, `CHANGELOG.md` has a
   section for the version, and docs have valid links, counts, and pinned refs.
3. **Consumption**:
   - `use.sh` reads `catalog.tsv` (zero-dependency shell parsing via `awk`).
   - `use.ps1` reads `catalog.json` (`Invoke-RestMethod`).
   - Both validate every `defaultTarget`, source path, and destination path
     before downloading.
   - Both download **all** files of an entry into a temporary staging directory,
     check for differing existing files, and write only if there are no
     conflicts (or `--force` / `-Force` is provided).
   - Git hooks whose `defaultTarget` is `.git/hooks` resolve the actual hook
     directory through `git rev-parse --git-path hooks`, honouring worktrees and
     `core.hooksPath`.

---

## 3. Command Guard Internals

`pre-tool-safety.js` processes each tool call through five layers:

1. **Agent adapter (`guard/adapters.js`)**: Extracts the command string from
   the agent's JSON payload and maps decisions (`allow` / `ask`) to that
   agent's output contract:
   - `antigravity`: `decision: "allow"` / `"force_ask"`.
   - `claude-code`: empty output on allow; `permissionDecision: "ask"` on match.
   - `codex`: empty output on allow; `permissionDecision: "deny"` (cannot prompt).
   - `cursor`: `permission: "allow"` / `"ask"`.
   - `gemini`: empty output on allow; `decision: "deny"` (cannot prompt).
2. **Tokenizer (`guard/shell-words.js`)**: Parses simple commands, quotes,
   pipelines and redirections, with `guard/quoting.js` finding where heredocs,
   here-strings and quoted text end. `evaluate.js` tries POSIX quoting and,
   when `\` or `` ` `` appears, also Windows/PowerShell quoting.
3. **Unwrapping (`guard/evaluate.js`)**: Strips shell keywords, env
   assignments, and launchers (`sudo`, `doas`, `env`, `nice`, `ionice`,
   `timeout`, `stdbuf`, `xargs`, `nohup`, `command`, `builtin`, `exec`,
   `setsid`), then recursively scans embedded commands (`sh -c`, `eval`, `iex`,
   `cmd /c`, `powershell -Command`). Encoded PowerShell commands
   (`-EncodedCommand` / `-e`) are flagged as uninspectable.
4. **Rule evaluators**:
   - `guard/git-rules.js`: Destructive `git` operations (`push --force`,
     deletions, `reset --hard`, `clean -f`, broad `checkout`/`restore`,
     `stash drop/clear`, `branch -D`, `reflog`, `gc --prune=now`,
     `filter-branch`/`filter-repo`, broad `rm -r`, `worktree remove -f`).
     `--force-with-lease` is allowed except onto `main` or `master`.
   - `guard/fs-rules.js` + `guard/paths.js`: Recursive deletes of broad root,
     home, current, or parent paths, `find -delete`/`-exec rm`, and direct disk
     writes (`dd`, `mkfs*`, `wipefs`, `shred`, `format`, device redirects).
   - `guard/data-rules.js`: Prisma destructive resets, SQL `DROP`/`TRUNCATE`
     and unqualified `DELETE FROM` on SQL clients (and non-text pipes, so
     ordinary CLI args like `node x.js --label "drop table"` do not prompt),
     Docker/Podman volume deletion, `terraform`/`tofu destroy` and
     `apply -auto-approve`, `redis-cli FLUSHALL`/`FLUSHDB`, `aws s3 rm --recursive`
     / `rb`, `gh repo delete`, `kubectl delete` of namespaces or `--all`, and `dropdb`.
5. **Shell launchers (`pre-tool-guard.sh`, `pre-tool-guard.ps1`)**: Thin
   wrappers delegating to `node pre-tool-safety.js` (honouring `PLAYBOOKS_NODE`).

---

## 4. Sanitization Scanner Internals

Both `sanitize-scan.sh` and `sanitize-scan.ps1` implement the same contract:

- **File selection**:
  - `--staged` / `-Staged`: staged index blobs only (no working-tree drift).
  - Default inside Git: `git ls-files --cached --others --exclude-standard`
    (tracked plus untracked non-ignored files).
  - Outside Git: recursive file walk skipping `.git/`.
- **Links**: a symbolic link contributes its target text and is never followed.
- **Empty results**: outside `--staged`, scanning no files in a non-empty directory exits `2`.
- **Content loading**: NUL bytes are stripped before matching so UTF-16 and
  mixed-encoding files are searched rather than silently skipped.
- **Rules**: Built-in `<name> <regex>` table kept identical between POSIX ERE
  and .NET regex, extended by `.sanitize-patterns` and
  `SANITIZE_EXTRA_PATTERNS` (comma-separated, preserving `{m,n}` quantifiers).
- **Exceptions**:
  - `credential-url` allows placeholder passwords and local/documentation hosts.
  - `.sanitizeignore` skips matching paths by glob.
  - Lines containing `sanitize:allow` are skipped.
  - `secret-assignment` accepts placeholders and runtime lookups, `OLDPWD` /
    `PWD` holding a path, and in source-code files a line that only passes a
    looked-up secret on by name (a keyword argument). The name must be all lower
    case or all upper case, and the path under a well-known root; a password that
    looks exactly like such an identifier or path is still accepted.
- **Output**: Prints `[FAIL] <file>:<line>: <rule-name>` (or committed `.env`
  file notice). **Matched values are never printed.**

---

## 5. Trust Boundaries & Failure Modes

| Component | Trust Boundary | On Failure / Unexpected Input |
| :--- | :--- | :--- |
| **Sanitization scanner** | Untrusted repository filenames, file contents, custom regexes, and env vars | **Fails closed (exit `2`)** if directory/git/regex/file read fails or a filename has control characters (shell scanner). Exit `1` on findings, `0` when clean. |
| **Git `pre-commit`** | Local Git index | **Fails closed (exit `1`)** if `sanitize-scan.sh` is missing alongside the hook, in `../../scripts/`, or `./scripts/`; otherwise `exec sh "$scanner" --staged .`. |
| **Remote installers (`use.sh` / `use.ps1`)** | Remote `catalog.json` / `catalog.tsv` treated as untrusted input | Rejects unsafe paths (`/` prefix, `~`, `\`, `:`, `..`). Downloads all files before writing; aborts with exit `1` on download error or differing local files (unless `--force` / `-Force`). |
| **Agentic guard (`pre-tool-safety.js`)** | Agent-supplied JSON payload and shell command string | **Fails closed**: unreadable stdin, invalid JSON, or missing command for shell tools triggers `ask`/`force_ask`/`deny`. Unknown `--format` exits `2`. **Catches mistakes, not a determined agent** (not a sandbox). |
| **Guard launchers (`pre-tool-guard.sh` / `.ps1`)** | Local `PATH` / `PLAYBOOKS_NODE` | **Fails closed** when `node` or `pre-tool-safety.js` is missing (emits `force_ask` for Antigravity, exits `2` for other formats). |
| **Agentic formatter (`post-tool-format.js`)** | Edited file path from agent payload | **Best-effort (fails open)**: ignores errors, never downloads formatters, 10s timeout, always prints `{}` so edits are never blocked. |
| **Dependency auditor (`audit_dependencies.py`)** | Official npm/PyPI HTTPS API responses and local manifests/lockfiles | Exit `0` when the audit completes; **failed registry lookups are recorded as `error:<msg>` and added to `ANOMALIES`**, never silently treated as clean. |
| **Reusable CI workflow (`sanitize.yml`)** | Caller repository code and PR contents | Takes the scanner from the workflow file's own repository and commit (`job.workflow_repository`, `job.workflow_sha`, or `inputs.ref`), except that pull requests in this repository use the base commit; **fails closed** if no source can be determined. **Not tamper-proof against the PR it checks**: the PR runs its own copy of the workflow, and ignore list, custom patterns, allow markers and gitleaks config come from its checkout. Also runs SHA-256-verified `gitleaks` when `gitleaks` is not `false`. |

---

## 6. Verification Architecture

- `npm run lint`: ESLint with `--max-warnings=0`.
- `npm run catalog`: `node scripts/catalog.mjs --check`.
- `npm test`: `node --test tests/*.test.mjs` and `python -m unittest discover -s tests -p "test_*.py"`.
- `npm run coverage`: Node built-in coverage (floors: 95% lines, 85% branches, 85% functions).
- `sh tests/shell-coverage.sh`: `kcov` line coverage for `scripts/`, `hooks/`, `templates/` (Linux, 90% floor).
- `node tests/ps-coverage.mjs`: PowerShell line tracing via `tests/ps-trace.ps1` (90% floor).
- Python coverage in CI: 90% floor (`coverage report --show-missing --fail-under=90`) using hashed tools in [tests/requirements-ci.txt](../tests/requirements-ci.txt).
- Full CI matrix in `.github/workflows/ci.yml`: ESLint, Ruff, ShellCheck, actionlint, PSScriptAnalyzer, Node/Python tests on Ubuntu/Windows/macOS, coverage jobs, full-history `gitleaks`, and `npm audit`. Dependency review runs when the repository variable `DEPENDENCY_REVIEW` is `true`, because it needs GitHub's dependency graph.
