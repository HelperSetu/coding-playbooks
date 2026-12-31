# Changelog

All notable changes to this project are documented in this file.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Security

- **Scanner (`scripts/sanitize-scan.sh`, `scripts/sanitize-scan.ps1`)**:
  - Added broader credential format coverage across GitHub, GitLab, AWS, Google, Anthropic, OpenAI, generic `sk-` API keys, Stripe, webhook signing secrets, Slack (tokens, app tokens, webhooks), Discord webhooks, Telegram bot tokens, npm, PyPI, SendGrid, Hugging Face, Razorpay, Dodo Payments, Twilio, DigitalOcean, Shopify, Supabase, Azure Storage, OpenRouter, Groq, xAI, Replicate, AWS secret access keys, Supabase service-role tokens, private keys, credentialed URLs (including `scheme+driver://`), and Unix/Windows home paths.
  - Stopped printing matched secret values so CI logs never become a secondary leak.
  - Removed built-in self-exclusions; every matching file is scanned unless explicitly skipped via `.sanitizeignore` or `sanitize:allow`.
  - Scans untracked non-ignored files and strips NUL bytes so UTF-16 and binary text are searched instead of silently skipped.
  - Fails closed with exit code `2` when the scan cannot complete (distinct from `1` for findings and `0` for clean), including when a non-empty directory yields no files to scan.
  - Reports how many files `.sanitizeignore` skipped, never follows symbolic links, and never prints a custom pattern that fails to compile.
  - Rejects `\d` and `[[:class:]]` in custom patterns, which the two regex dialects read differently.
- **Command safety guard (`hooks/agentic/scripts/guard/`)**:
  - Rewrote the guard as a command parser (`shell-words.js`, `evaluate.js`, `git-rules.js`, `fs-rules.js`, `data-rules.js`, `paths.js`, `adapters.js`) instead of text matching; fails closed on unreadable payloads or missing Node.js.
  - Unwraps launchers (`sudo`, `doas`, `env`, `nice`, `ionice`, `timeout`, `stdbuf`, `xargs`, `nohup`, `command`, `builtin`, `exec`, `setsid`) and nested shell invocations (`sh -c`, `eval`, `iex`, `cmd /c`, `powershell -Command`); flags encoded PowerShell commands.
  - Reads heredocs, PowerShell here-strings and `$'…'` so that an apostrophe in a commit message cannot hide later commands, and asks when a quote or substitution is never closed.
  - Clearly scoped as a safety net against accidental mistakes, not a sandbox.
- **Installers (`scripts/use.sh`, `scripts/use.ps1`)**:
  - Download every file of a catalog entry into a temporary directory before writing anything.
  - Reject unsafe catalog paths (absolute paths, `~`, `\`, `:`, or `..` segments).
  - Never overwrite existing files that differ without `--force` / `-Force`.
- **Reusable CI workflow (`.github/workflows/sanitize.yml`)**:
  - Takes the scanner from the repository and commit of the workflow file itself (`job.workflow_repository`, `job.workflow_sha`), never from the tree being scanned, whatever event the caller runs on. `inputs.ref` overrides the commit; the run fails closed if no source can be determined.
  - For pull requests in this repository, takes the scanner from the base commit (`github.event.pull_request.base.sha`), so editing `scripts/` does not change the scanner that checks that pull request. This does not make the gate tamper-proof: a pull request runs its own copy of the workflow file, and `.sanitizeignore`, `.sanitize-patterns`, `sanitize:allow` markers and gitleaks configuration are read from its checkout. Review changes to those before merging.
  - Adds SHA-256-verified gitleaks (`8.30.1`) scan controlled by the `gitleaks` input (default `true`).

### Fixed

- **Scanner parity & customization**: Both POSIX `sh` and PowerShell scanners share identical rules, `allowed-urls` exceptions for placeholder/local `credential-url` hosts, `--staged` / `-Staged` mode, inline `sanitize:allow` marker, `.sanitizeignore`, `.sanitize-patterns`, and `SANITIZE_EXTRA_PATTERNS` (comma splitting preserves `{m,n}` quantifiers). Patterns must be valid in both POSIX ERE and .NET regex.
- **Scanner false positives**: `OLDPWD` / `PWD` holding a path, and in source code a line that only passes a looked-up value on (such as `settings.api_key` given as a keyword argument), are no longer reported as secrets. These exceptions are narrow (single-case identifiers, paths under well-known roots), but a password shaped exactly like one is accepted. The `sh` scanner now ignores the CR of CRLF lines when applying exceptions, as the PowerShell scanner already did.
- **Git hooks (`hooks/git/`)**:
  - `pre-commit` now invokes `sanitize-scan.sh` installed next to it (or in `../../scripts/` / `./scripts/`) and blocks commits if missing.
  - `branch-name` installs as a `pre-push` hook alongside `check-branch-name.mjs`.
  - Git hook scripts are now executable and installers honour worktrees and `core.hooksPath` via `git rev-parse --git-path hooks`.
- **Safe dependency audit (`skills/safe-dependency-upgrade/scripts/`)**:
  - Failed npm/PyPI registry lookups are now recorded under `ANOMALIES` as `Lookup failed:` instead of being reported as clean.
  - Fixed false "nonexistent floor" results for partial ranges (e.g., `^1.2`), PyPI post-releases (e.g., `1.0.post1`), environment markers (`; ...`), and upper-bound/excluding operators (`<`, `<=`, `!=`).
  - Only skip vendored directory names inside `--root` so checkouts sitting under folders like `build` or `dist` still work.
  - Ignore non-registry npm specs containing `:` (`workspace:`, `file:`, `git+https:`, `npm:`, URLs).
- **Templates**: Templates now install under their real target filenames (`.editorconfig`, `.gitignore`, `.env.example`, `.pre-commit-config.yaml`, `.secretlintrc.json`, `Dockerfile`, `.dockerignore`, `.husky/pre-commit`, `src/content.config.ts`, `analysis_options.yaml`).
- **PowerShell remote scan guidance**: Documented downloading `sanitize-scan.ps1` to a file and running `powershell -File .\sanitize-scan.ps1` so `exit` does not terminate the user's shell.

### Added

- **Per-agent hook configs (`hooks/agentic/`)**:
  - `hooks/agentic/hooks.json` (Antigravity, `.agents/hooks.json`).
  - `hooks/agentic/claude-code/settings.json` (`.claude/settings.json`; verified in Claude Code 2.1.358).
  - `hooks/agentic/codex/hooks.json` (`.codex/hooks.json`; denies because Codex cannot prompt; no formatter).
  - `hooks/agentic/cursor/hooks.json` (`.cursor/hooks.json`; Cursor / Grok Build desktop, `failClosed: true`).
  - `hooks/agentic/gemini/settings.json` (`.gemini/settings.json`; denies because Gemini CLI cannot prompt).
  - All agent configs other than Claude Code 2.1.358 were verified by running the configured command strings per each vendor's documentation *(verified against documentation only)*.
- **Catalog generator and checker (`scripts/catalog.mjs`)**: `--write` regenerates `catalog.tsv` and `rawUrl` fields from `catalog.json` (now 47 entries); `--check` validates parity, safe paths, file existence, `plugin.json` version, `CHANGELOG.md` entry, relative links, raw URLs, pinned versions, and doc counts.
- **Installer mirror flag**: `--base-url` / `-BaseUrl` on `scripts/use.sh` and `scripts/use.ps1`.
- **New stack bundle (`go`)**: Matched rule (`rules/stacks/go.md`), skill (`skills/stacks/go/SKILL.md`), and templates (`templates/stacks/go/golangci.yml` installing as `.golangci.yml`, `templates/stacks/go/ci.yml` installing as `.github/workflows/ci.yml`) covering Go 1.26+, `golangci-lint` v2, fail-closed config, embedded advisory-locked migrations, parameterized SQL, webhook signature verification, idempotent consumers, and `-race` / coverage / `govulncheck` CI gates.
- **New skill**: `skills/codebase-navigation-graphify/SKILL.md` for local code-graph navigation with `graphify` (`--code-only`, pinned `0.9.100`).
- **Tests, lint, and coverage (`tests/`, `package.json`, `eslint.config.mjs`)**:
  - Dev-only `package.json` (consumers still need no dependencies).
  - `node:test` and Python `unittest` suites covering the scanner, guard, adapters, formatter, Git hooks, branch-name check, catalog, installer, and dependency audit.
  - Coverage runners: JavaScript 95% lines / 85% branches / 85% functions, shell 90% lines (`tests/shell-coverage.sh`, Linux + `kcov`), PowerShell 90% lines (`tests/ps-coverage.mjs`), Python 90% lines (`tests/requirements-ci.txt` for CI tooling).
- **CI for this repository**: ESLint, Ruff, ShellCheck, actionlint and PSScriptAnalyzer; tests on Linux, Windows and macOS; coverage floors; full-history gitleaks; CodeQL; Dependabot; and dependency review once the repository's dependency graph is enabled. Actions and downloaded tools are pinned by digest.
- **Documentation**: Added `CHANGELOG.md`, `docs/architecture.md`, `docs/runbook.md`, decision records under `docs/adr/` and a pull request template.

### Changed

- **Guard coverage & honesty**: Added checks for commands piped into a shell, `su -c`, `busybox`, `find -exec` subcommands, `cd <dir> && rm -rf <child>`, `/var/lib/*` and critical system roots, `git checkout -- <path>`, `terraform apply -auto-approve`, unqualified SQL `DELETE FROM`, `redis-cli FLUSHALL`/`FLUSHDB`, `aws s3 rm --recursive`/`rb`, `gh repo delete`, and `Get-ChildItem -Recurse | Remove-Item`. Switched SQL detection from a bystander blocklist to a SQL-client allowlist (plus non-text pipes) so ordinary CLI arguments like `node x.js --label "drop table"` do not prompt. Clearly described as catching mistakes, not stopping a determined agent.
- **Formatter hook (`hooks/agentic/scripts/post-tool-format.js`)**: Project-local `node_modules/prettier` no longer executes unless the user opts the repository in via `PLAYBOOKS_TRUSTED_REPOS` (and never walks above that root or escapes `node_modules/prettier`). Bare `ruff`, `gofmt`, and `dart` names are resolved strictly to absolute, non-CWD `PATH` entries with `NoDefaultCurrentDirectoryInExePath=1` so Windows CWD hijacking cannot execute a planted binary.
- **Scanner (`scripts/sanitize-scan.sh`, `scripts/sanitize-scan.ps1`)**: Flagged `*.env` / `*.env.*` filenames (such as `production.env`) while keeping example/template/sample env files allowed, and added case-insensitive `secret-assignment` (including `TOKEN`, `PWD`, `API_?KEY`, `SIGNING[-_]?KEY`, `SECRET_?KEY`, `PRIVATE_?KEY`, `ACCESS_?TOKEN`, `AUTH_?TOKEN`) and `bearer-token` rules plus `pk_live_` detection in `stripe-key`, with case-insensitive placeholder allowlisting.
- **Command guard (`hooks/agentic/scripts/guard/`)**: Stopped treating match-all `find` filters (e.g., `-name '*'`, `-path './*'`, `-regex '.*'`) as narrowing filters; flagged `git restore <path>` (unless `--staged`/`-S` only), `git checkout <ref> <path>`, and trailing-slash `git checkout <dir>/`; recursed into `ssh` remote commands and `docker`/`docker-compose`/`podman`/`kubectl exec` commands without re-joining quoted arguments; and flagged `gh api` `DELETE` requests (`-X DELETE`, `-XDELETE`, `--method DELETE`, `--method=DELETE`).
- **Go CI template (`templates/stacks/go/ci.yml`)**: Added a `Check released migrations` job that rejects edits, deletes, or renames (`--no-renames --diff-filter=MDT`) to existing SQL files under `migrations/` relative to the PR base or previous commit on `main`.
- **Guard policy**: `git push --force-with-lease` is now allowed except onto `main` or `master`.
- **Guard launchers**: `hooks/agentic/scripts/pre-tool-guard.sh` and `.ps1` are now thin launchers that delegate to `pre-tool-safety.js` via Node.js (`PLAYBOOKS_NODE` override supported) and fail closed if Node.js or the script is missing.
- **Formatter (`hooks/agentic/scripts/post-tool-format.js`)**: Runs only already-installed local formatters (resolving local `prettier` via `node` directly instead of npm `.cmd` shims on Windows), never downloads anything, and never blocks the agent.
- **Dependency audit structure**: Split `audit_dependencies.py` into `audit_dependencies.py`, `dep_collect.py`, and `dep_registry.py` (Python 3.11+ required).
- **Catalog count & pinned refs**: Updated catalog to 47 entries; docs/URLs remain pinned to the latest released tag (`v0.2.0`) until the next release is tagged.
- **Reusable workflow inputs**: `.github/workflows/sanitize.yml` `ref` input now defaults to empty (`""`), using `job.workflow_sha`.

### Removed

- Removed `hooks/agentic/scripts/stop-verify.js`.

### Upgrade Notes (Breaking Changes)

- **`git/pre-commit`**: Re-install `hook git/pre-commit` so `sanitize-scan.sh` is placed alongside it; standalone `pre-commit` now blocks commits if the scanner cannot be found.
- **`git/branch-name`**: Now installs as `.git/hooks/pre-push` instead of `branch-name`. Remove any stale manual hook reference if you previously wired it to a different name.
- **`use.sh` / `use.ps1`**: Existing files that differ now abort installation unless `--force` / `-Force` is passed. Use `--print` / `-Print` to inspect and merge existing agent settings files.
- **Agentic hooks**: Node.js is now required for the guard and formatter. Re-install using the per-agent catalog entry (`agentic`, `agentic/claude-code`, `agentic/codex`, `agentic/cursor`, or `agentic/gemini`) and remove any reference to the removed `stop-verify.js`.
- **Templates**: Re-installing templates now writes them directly to their real filenames (e.g., `.editorconfig`, `Dockerfile`, `src/content.config.ts`). Back up local customizations before running with `--force`.
- **Dependency audit script**: If you copied `audit_dependencies.py` alone, copy the sibling `dep_collect.py` and `dep_registry.py` files as well and run on Python 3.11+.
- **Reusable workflow**: Callers relying on the old `ref: "main"` default should omit `ref` (empty default runs the workflow's own commit) and optionally set `gitleaks: false` if they do not want gitleaks to run.

## [0.2.0] - 2026-12-20

### Added

- Generic tooling, symmetric stack playbooks (`typescript-node`, `python-fastapi`, `astro`, `flutter-dart`, `containers-docker`) with matched Rule + Skill + Template bundles.
- `monorepo-hygiene` and `contract-sync` skills, plus `rules/monorepo.md` and `docs/ecosystem-links.md`.
- `safe-dependency-upgrade` skill and initial `audit_dependencies.py`.
- `hooks/git/branch-name`, `hooks/git/check-branch-name.mjs`, `hooks/agentic/scripts/pre-tool-safety.js`, `post-tool-format.js`, and `stop-verify.js` (removed under `[Unreleased]`).
- Templates for Husky, `pre-commit-config.yaml`, `secretlintrc.json`, and stack configs.

### Fixed

- Ignored and removed tracked Python `__pycache__` artifacts.

## [0.1.1] - 2026-12-20

### Added

- Added `llms.txt` for AI/GEO discoverability and concise CTAs across playbooks, scripts, and templates.

### Changed

- Expanded `README.md`, `CONTRIBUTING.md`, `docs/remote-usage.md`, and `plugin.json` metadata.

## [0.1.0] - 2026-12-20

### Added

- Initial scaffold of portable playbooks, URI catalog (`catalog.json` / `catalog.tsv`), core skills (`public-sanitization`, `repo-hygiene`), reviewer agent personas, universal and security rules, workflow guides, Git and agentic hook stubs, sanitization scanners, selective installers, reusable GitHub Actions workflows, and Apache-2.0 compliance files (`LICENSE`, `NOTICE`, `THIRD_PARTY_NOTICES.md`, `CONTRIBUTING.md`, `SECURITY.md`).

### Fixed

- Fixed `LICENSE` line breaks for standard Apache-2.0 detection.
