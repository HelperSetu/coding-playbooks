# Operations Runbook

Routine maintenance and incident procedures for `coding-playbooks`.

---

## 1. Releasing a New Version (`vX.Y.Z`)

1. **Bump version metadata**:
   - Update `"version"` in [catalog.json](../catalog.json) and [plugin.json](../plugin.json).
   - Add a `## [X.Y.Z] - YYYY-MM-DD` section to [CHANGELOG.md](../CHANGELOG.md) (Keep a Changelog format), including upgrade notes for any breaking changes.
2. **Regenerate catalog and update pinned refs**:
   ```sh
   node scripts/catalog.mjs --write
   ```
   Update pinned `vX.Y.Z` references across `README.md`, `llms.txt`, `CONTRIBUTING.md`, `SECURITY.md`, `docs/`, and `skills/` (excluding `docs/adr/` and `CHANGELOG.md`, which may cite earlier releases).
3. **Run local verification**:
   ```sh
   npm run lint
   node scripts/catalog.mjs --check
   sh scripts/sanitize-scan.sh .
   npm test
   npm run coverage
   node tests/ps-coverage.mjs
   sh tests/shell-coverage.sh   # Linux with kcov
   ```
4. **Merge to `main` and wait for CI**:
   - `.github/workflows/validate-catalog.yml`: catalog parity and doc validation (`node scripts/catalog.mjs --check`).
   - `.github/workflows/sanitize.yml`: sanitization scanner + SHA-256-verified `gitleaks`.
   - `.github/workflows/ci.yml`: ESLint, Ruff, ShellCheck, actionlint, PSScriptAnalyzer, tests across Ubuntu/Windows/macOS, coverage floors (JS 95% lines, Python 90%, PowerShell 90%, shell 90% via `kcov`), full-history `gitleaks` and `npm audit`. PR dependency review is skipped until the dependency graph is enabled and the repository variable `DEPENDENCY_REVIEW` is set to `true`.
5. **Tag after merge**:
   ```sh
   git checkout main
   git pull --ff-only
   git tag -a vX.Y.Z -m "Release vX.Y.Z"
   git push origin vX.Y.Z
   ```
6. **Smoke-check remote URIs**:
   Verify `https://raw.githubusercontent.com/HelperSetu/coding-playbooks/vX.Y.Z/catalog.json` and `scripts/use.sh --ref vX.Y.Z --list` resolve cleanly.

---

## 2. Adding a Catalog Entry

1. Place the new files under one of the published directories: `agents/`, `hooks/`, `rules/`, `skills/`, `templates/`, or `workflows/`.
2. Add an entry to `items` in [catalog.json](../catalog.json):
   - Use `kind`, `id`, `defaultTarget`, `basePrefix`, `files`, `tags`, and a single-line `description` (no tabs or newlines).
   - Use `"source/path:dest/name"` syntax inside `files` whenever a file is renamed on install or pulled from outside `basePrefix`.
   - Never use absolute paths, `~`, `\`, `:`, or `..` in `defaultTarget` or `files`.
3. Regenerate and validate:
   ```sh
   node scripts/catalog.mjs --write
   node scripts/catalog.mjs --check
   ```
4. Add unit/install tests in `tests/` (if the entry adds executable scripts or hooks) and update `llms.txt` / `README.md` (including any `All <N>` count).
5. Run `sh scripts/sanitize-scan.sh .` and `npm test`.

---

## 3. Updating Pinned Tool Versions

Keep all pinned tool versions reviewed and tested before merging:

| Tool Pin Location | What Is Pinned | How to Update |
| :--- | :--- | :--- |
| [package.json](../package.json) & `package-lock.json` | Dev-only ESLint packages (`@eslint/js`, `eslint`, `globals`) | Update versions, regenerate lockfile, run `npm run lint` and `npm test`. |
| [tests/requirements-ci.txt](../tests/requirements-ci.txt) | CI-only Python wheels (`coverage`, `ruff`) with SHA-256 hashes | Update versions and hashes from PyPI for the target CI platform; run Python tests and lint. |
| [templates/pre-commit-config.yaml](../templates/pre-commit-config.yaml) | `pre-commit-hooks`, `gitleaks`, `actionlint`, optional `ruff-pre-commit` | Update `rev:` tags against upstream releases and verify syntax. |
| [skills/codebase-navigation-graphify/SKILL.md](../skills/codebase-navigation-graphify/SKILL.md) | `graphifyy` CLI version (currently `0.9.100`) | Re-test all documented commands against the new release before bumping. |

Remember: never introduce runtime dependencies for consumers of `coding-playbooks`.

---

## 4. Handling a Scanner False Positive or Missed Secret

### False positive

1. Confirm the flagged line genuinely contains no credential or private data (remember: the scanner prints `<file>:<line>: <rule-name>`, never the matched value).
2. Choose the narrowest fix:
   - **Single non-secret line** (e.g., documentation example or test fixture): append an inline comment containing `sanitize:allow`.
   - **Non-sensitive file path**: add a glob entry to `.sanitizeignore`.
   - **Overly broad built-in rule**: tighten the regex in **both** [scripts/sanitize-scan.sh](../scripts/sanitize-scan.sh) and [scripts/sanitize-scan.ps1](../scripts/sanitize-scan.ps1) (must stay valid in both POSIX ERE and .NET regex).
3. Add a regression test in `tests/scanner.test.mjs` and confirm both scanners pass.

### Missed secret

1. **If a real secret was committed**:
   - Rotate or revoke the credential immediately with its provider.
   - Notify privately via GitHub Security Advisories if the leak is in this public repository (see [SECURITY.md](../SECURITY.md)).
   - Rewrite history / purge the blob if appropriate after rotation.
2. **Close the detection gap**:
   - Add a regex rule (valid in **both** POSIX ERE and .NET regex) to the rule table in **both** `scripts/sanitize-scan.sh` and `scripts/sanitize-scan.ps1` (or test locally first via `.sanitize-patterns` or `SANITIZE_EXTRA_PATTERNS`).
   - Add positive and negative test cases to `tests/scanner.test.mjs` using synthetic, non-real placeholder strings.
   - Run `sh scripts/sanitize-scan.sh .` and verify no existing docs/tests trigger false positives.

---

## 5. Handling a Guard False Positive or Bypass

### False positive

1. Identify which module flagged the command under `hooks/agentic/scripts/guard/` (`evaluate.js`, `git-rules.js`, `fs-rules.js`, `data-rules.js`, `paths.js`).
2. Reproduce it directly with Node.js (example):
   ```sh
   printf '{"tool_name":"Bash","tool_input":{"command":"git push --force-with-lease origin feat/x"}}' \
     | node hooks/agentic/scripts/pre-tool-safety.js --format=claude-code
   ```
3. Make the smallest rule change that preserves safety for genuinely destructive variants (for example, adding a read-only bystander program or narrowing flag parsing).
4. Add regression tests in `tests/guard.test.mjs` (and `tests/guard-adapters.test.mjs` if payload/output shapes are affected).
5. Run `npm run lint`, `npm test`, and `npm run coverage` (95% line floor).

### Bypass

- Remember the guard **catches common mistakes, not a determined agent** (it is not a sandbox). Deliberately obfuscated commands (variable construction, runtime decoding, external scripts) can get through by design.
- If an **accidental** destructive command shape slips through (e.g., an unhandled wrapper flag, alias, or shell quoting form):
  1. Add a failing test case reproducing the command in `tests/guard.test.mjs`.
  2. Update the parser (`shell-words.js` / `evaluate.js`) or matching rule module.
  3. Re-run `npm run lint`, `npm test`, and `npm run coverage` (plus `tests/shell-coverage.sh` / `tests/ps-coverage.mjs` if launchers changed).
  4. Never rely on the guard alone when running untrusted commands; enforce OS/container sandboxing and agent permission prompts.
