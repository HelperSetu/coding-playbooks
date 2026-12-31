# Remote URI Consumption Guide

`coding-playbooks` is designed so any project, CI pipeline, developer shell, or
agentic coding tool can fetch, invoke, or extend individual files **by URI** without
cloning the entire repository.

> **Supply-chain tip:** Pin a release tag (`v0.2.0`) or a full 40-character
> commit SHA whenever stability and integrity matter.
>
> **Version compatibility note:** The latest released tag is `v0.2.0`. The
> following items and flags are unreleased (added on this branch after `v0.2.0`)
> and will **not** work against `v0.2.0` — pin a commit SHA after merge or wait
> for the next release tag:
> - `skill codebase-navigation-graphify` and the `go` stack bundle (`rule`, `skill`, templates)
> - Per-agent hook bundles (`agentic/claude-code`, `agentic/codex`, `agentic/cursor`, `agentic/gemini`)
> - `use.sh --force` / `--base-url` and `use.ps1 -Force` / `-BaseUrl`
> - `sanitize-scan.sh --staged` and `sanitize-scan.ps1 -Staged`
> - `git/branch-name` installing as `pre-push` and `git/pre-commit` bundling `sanitize-scan.sh`
> - Template renaming (`.editorconfig`, `Dockerfile`, etc.)
> - `.github/workflows/sanitize.yml` `gitleaks` input and empty `ref` default (`job.workflow_sha`)

---

## 1. Machine-Readable & AI Discovery (`llms.txt` & `catalog.json`)

Fetch the GEO summary or catalog index to discover all available skills, agents,
rules, workflows, hooks, scripts, and templates along with their raw paths:

```sh
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/llms.txt
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/catalog.json
```

`catalog.json` is the source of truth; `catalog.tsv` is generated from it via
`node scripts/catalog.mjs --write`.

---

## 2. Direct Raw Content URIs

Any agentic tool, HTTP client, or `curl` invocation can pull a single Markdown file
or config directly:

- **Universal Agent Rules (`AGENTS.md`)**:
  `https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/rules/AGENTS.md`
- **Monorepo Rules**:
  `https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/rules/monorepo.md`
- **Safe Dependency Upgrade Skill**:
  `https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/skills/safe-dependency-upgrade/SKILL.md`
- **Public Sanitization Skill**:
  `https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/skills/public-sanitization/SKILL.md`
- **Codebase Navigation (`graphify`) Skill** *(unreleased — not in `v0.2.0`)*:
  `https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/skills/codebase-navigation-graphify/SKILL.md`
- **Stack Skill Example (`python-fastapi`)**:
  `https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/skills/stacks/python-fastapi/SKILL.md`
- **Code Reviewer Agent Persona**:
  `https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/agents/code-reviewer.md`

Example — pull universal rules into any repo:

```sh
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/rules/AGENTS.md -o AGENTS.md
```

---

## 3. Selective Fetch / Install via `use.sh` or `use.ps1`

Both installers:

- Download **every file** of an entry into a temporary directory before writing anything.
- **Refuse to overwrite** existing files that differ unless `--force` / `-Force` is passed.
- Reject unsafe catalog paths (absolute paths, `~`, `\`, `:`, or `..` segments).
- Support `--base-url URL` / `-BaseUrl URL` to fetch from a mirror instead of `raw.githubusercontent.com`.
- Honour Git worktrees and `core.hooksPath` when installing Git hooks (resolved via `git rev-parse --git-path hooks`).
- Install templates under their real target filenames (for example: `.editorconfig`, `.gitignore`, `.env.example`, `.pre-commit-config.yaml`, `.secretlintrc.json`, `Dockerfile`, `.dockerignore`, `.husky/pre-commit`, `src/content.config.ts`, `analysis_options.yaml`).

### POSIX Shell (`sh` / `bash` / `zsh`)

```sh
# List all catalog entries
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/use.sh | sh -s -- --ref v0.2.0 --list

# Install a core or stack skill into .agents/skills/
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/use.sh | sh -s -- --ref v0.2.0 skill safe-dependency-upgrade
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/use.sh | sh -s -- --ref v0.2.0 skill stacks/typescript-node

# Claude Code reads .claude/skills (not .agents/skills) — override --target-dir
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/use.sh | sh -s -- --ref v0.2.0 --target-dir .claude/skills/safe-dependency-upgrade skill safe-dependency-upgrade

# Install Git hooks
#   (unreleased: git/pre-commit installs pre-commit + sanitize-scan.sh next to it;
#    git/branch-name installs branch-name as pre-push + check-branch-name.mjs)
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/use.sh | sh -s -- --ref v0.2.0 hook git/pre-commit
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/use.sh | sh -s -- --ref v0.2.0 hook git/branch-name

# Install a template (unreleased: installed under its real filename, e.g. .editorconfig)
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/use.sh | sh -s -- --ref v0.2.0 template editorconfig

# Overwrite differing files explicitly, or preview without writing
# (--force and hook agentic/claude-code are unreleased — not in v0.2.0)
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/use.sh | sh -s -- --ref v0.2.0 --force template editorconfig
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/use.sh | sh -s -- --ref v0.2.0 --print hook agentic/claude-code
```

### Windows PowerShell

```powershell
# Download once, inspect, and run (-Force, -BaseUrl, and agentic/claude-code are unreleased — not in v0.2.0)
irm https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/use.ps1 -OutFile use.ps1
.\use.ps1 -Ref v0.2.0 -List
.\use.ps1 -Ref v0.2.0 -Kind skill -Name safe-dependency-upgrade
.\use.ps1 -Ref v0.2.0 -TargetDir .claude/skills/safe-dependency-upgrade -Kind skill -Name safe-dependency-upgrade
.\use.ps1 -Ref v0.2.0 -Print -Kind hook -Name agentic/claude-code
.\use.ps1 -Ref v0.2.0 -Force -Kind template -Name editorconfig
.\use.ps1 -BaseUrl https://mirror.example.com/playbooks -Kind rule -Name AGENTS
```

---

## 4. Installing Agentic Hook Bundles

The command safety guard (`pre-tool-safety.js` and `guard/*.js`) and formatter
(`post-tool-format.js`) require **Node.js** on `PATH` (or `PLAYBOOKS_NODE` when
invoked via the `pre-tool-guard.sh` / `pre-tool-guard.ps1` launchers). The guard
catches common mistakes; it is **not a sandbox and will not stop a determined
agent**. The formatter never executes project-local `node_modules/prettier`
unless the user opts the repository in via `PLAYBOOKS_TRUSTED_REPOS`.

| Catalog Entry | Default Install Path | Hooks Included | Notes |
| :--- | :--- | :--- | :--- |
| `hook agentic` | `.agents/hooks.json` + `.agents/scripts/` | Guard (`force_ask`) + formatter | Antigravity |
| `hook agentic/claude-code` | `.claude/settings.json` + `.claude/hooks/playbooks/` | Guard (`ask`, `onFailure: block`) + formatter | Verified in Claude Code 2.1.358 |
| `hook agentic/codex` | `.codex/hooks.json` + `.codex/hooks/playbooks/` | Guard only (`deny`; no formatter) | Codex hooks cannot prompt |
| `hook agentic/cursor` | `.cursor/hooks.json` + `.cursor/hooks/playbooks/` | Guard (`ask`, `failClosed: true`) + formatter | Cursor / Grok Build desktop |
| `hook agentic/gemini` | `.gemini/settings.json` + `.gemini/hooks/playbooks/` | Guard (`deny`) + formatter | Gemini CLI hooks cannot prompt. Consumer tier ended June 2026; enterprise/API keys still work |

Except for Claude Code 2.1.358, the other agent configs were verified by running
the configured command strings against vendor documentation (verified against
documentation only).

```sh
# Install one bundle (replace <id> with agentic, agentic/claude-code, agentic/codex, agentic/cursor, or agentic/gemini)
# Note: agentic/* per-agent bundles are unreleased (not in v0.2.0).
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/use.sh | sh -s -- --ref v0.2.0 hook agentic/claude-code
```

### When a settings or hooks file already exists

Because `use.sh` and `use.ps1` refuse to overwrite differing files without
`--force` / `-Force`, do **not** clobber your existing `.claude/settings.json`,
`.codex/hooks.json`, `.cursor/hooks.json`, `.gemini/settings.json`, or
`.agents/hooks.json`. Instead:

1. Inspect the bundle's JSON config without writing anything:
   ```sh
   curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/use.sh | sh -s -- --ref v0.2.0 --print hook agentic/claude-code
   ```
   (PowerShell: `.\use.ps1 -Ref v0.2.0 -Print -Kind hook -Name agentic/claude-code`.)
2. Copy the hook script files into the target directory (or install into a temp
   folder with `--target-dir /tmp/pb-hook` and move the `hooks/playbooks/` directory
   into place).
3. Merge the `hooks` entries from the printed JSON into your existing settings file
   manually so your other permissions, MCP servers, and hooks stay intact.

---

## 5. Direct Remote Sanitization Scan

Run the repository sanitization check in any project directory without copying
scripts into your codebase. The scanner inspects tracked and untracked non-ignored
files (or staged content with `--staged` / `-Staged`), strips NUL bytes so UTF-16
text is scanned, never prints matched secret values, and exits `0` (clean), `1`
(findings), or `2` (scan could not complete).

### POSIX Shell

```sh
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/sanitize-scan.sh | sh

# Scan staged content only (unreleased — not in v0.2.0)
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/sanitize-scan.sh | sh -s -- --staged .
```

### PowerShell

Download to a file and run it with `powershell -File`. Do **not** invoke the
script with `Invoke-Expression` / `[scriptblock]::Create(...)` because `exit`
inside the script would close your shell session.

```powershell
irm https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/sanitize-scan.ps1 -OutFile sanitize-scan.ps1
powershell -File .\sanitize-scan.ps1
# Or staged content only (unreleased — not in v0.2.0):
powershell -File .\sanitize-scan.ps1 -Staged
```

---

## 6. GitHub Actions Reusable Workflow (`workflow_call`)

Invoke the sanitization gate directly from another repository's `.github/workflows/*.yml`:

```yaml
name: Sanitization Gate
on: [pull_request, push]

jobs:
  sanitize:
    uses: HelperSetu/coding-playbooks/.github/workflows/sanitize.yml@v0.2.0
    with:
      extra-forbidden-patterns: ""
      gitleaks: true
      ref: ""
```

Inputs in unreleased (`main`) *(note: `v0.2.0` only supports `extra-forbidden-patterns` and `ref` with default `"main"`, not `gitleaks`)*:

- `extra-forbidden-patterns` (default `""`): Additional forbidden regex patterns (comma-separated, preserving `{m,n}` quantifiers). Patterns must be valid in both POSIX ERE and .NET regex.
- `gitleaks` (default `true`): Runs gitleaks (`8.30.1`, SHA-256 verified) alongside the built-in scanner.
- `ref` (default `""`): Leave empty to run the scanner from the same commit as the reusable workflow (`job.workflow_repository` at `job.workflow_sha`, never the scanned repository's copy). Set it to use another `coding-playbooks` commit. Fails closed if no source can be determined; where `job.workflow_*` is unavailable (GitHub Enterprise Server), `ref` is required.

The workflow keeps the scanner script out of the caller's reach, not the whole gate: `.sanitizeignore`, `.sanitize-patterns`, `sanitize:allow` markers and gitleaks configuration are read from the scanned checkout, and a pull request can edit the workflow that calls it. Review those changes before merging.

---

## 7. Extending Without Forking

1. **Extend Rules**: Import or copy `rules/AGENTS.md` into your project's `AGENTS.md`
   and append project-specific sections below a local marker.
   - Claude Code reads `AGENTS.md` only when there is no `CLAUDE.md`; if you have
     one, add `@AGENTS.md` to import it.
   - Gemini CLI reads `AGENTS.md` only when configured via its `context.fileName` setting.
2. **Extend Workflows**: Wrap the reusable GitHub Actions workflow (`workflow_call`)
   and add repo-specific jobs before or after it.
3. **Extend Sanitization**:
   - `.sanitizeignore`: One glob per line (comments start with `#`) to skip matching paths.
   - `.sanitize-patterns`: One custom regex per line.
   - `SANITIZE_EXTRA_PATTERNS`: Environment variable with newline- or comma-separated regexes (`{m,n}` quantifiers are preserved).
   - Custom regexes must be valid in **both POSIX ERE and .NET regex** so `sanitize-scan.sh` and `sanitize-scan.ps1` stay in parity.
   - `sanitize:allow`: Inline comment marker to suppress findings on a specific non-secret line.
4. **External Ecosystem Skills**: See [docs/ecosystem-links.md](./ecosystem-links.md) for
   official framework toolkits linked upstream (Angular, Graphify).

---

Useful? Star [HelperSetu/coding-playbooks](https://github.com/HelperSetu/coding-playbooks) on GitHub to keep track of new playbooks and updates.
