# Coding Playbooks — Portable Agent Skills, `AGENTS.md` Rules, Git Hooks & Dev Workflows

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](./LICENSE)
[![AI Discovery: llms.txt](https://img.shields.io/badge/GEO-llms.txt-informational.svg)](./llms.txt)
[![Catalog: JSON & TSV](https://img.shields.io/badge/URI_Catalog-catalog.json-brightgreen.svg)](./catalog.json)

**Stop rewriting the same AI coding rules, review prompts, pre-commit secret scanners, stack baselines, and CI checks in every repo.**

`coding-playbooks` is an open-source, **language-agnostic, runtime-agnostic, and tool-agnostic** library of reusable **Agent Skills (`SKILL.md`)**, **universal & stack-specific engineering rules (`AGENTS.md`)**, **agent personas**, **Git & lifecycle hooks**, **CI workflows**, and **project templates** for both agentic and non-agentic software development.

Every file is **directly addressable by URI**—fetch, execute, or extend individual playbooks over HTTPS without cloning the repository. Consumers need no package dependencies.

> **Find this useful?** ⭐ [**Star `HelperSetu/coding-playbooks` on GitHub**](https://github.com/HelperSetu/coding-playbooks) to bookmark it for your team and help other builders discover portable, open-source playbooks.

---

## Why Use `coding-playbooks`?

- **Zero-clone remote consumption**: Reference any Markdown file, script, Git hook, or GitHub Actions `workflow_call` by pinned tag URI (e.g., `@v0.2.0`).
- **Per-agent hook bundles & safety guard**: Separate hook configs for Antigravity, Claude Code, Codex, Cursor (also called Grok Build desktop), and Gemini CLI, backed by a command-parsing safety guard.
- **Public-safe & compliance-first**: Built-in POSIX `sh` and PowerShell sanitization scanners (no matched values printed, exit `0`/`1`/`2`), plus **Apache-2.0** and `THIRD_PARTY_NOTICES.md` attribution hygiene.
- **Symmetric stack bundles**: Each included stack (`typescript-node`, `python-fastapi`, `astro`, `flutter-dart`, `containers-docker`, `go`) ships a matched **Rule + Skill + Template** trio.
- **Safe installs**: `use.sh` / `use.ps1` download all files before writing, never overwrite differing files without `--force` / `-Force`, reject unsafe catalog paths, and honour worktrees and `core.hooksPath`.

---

## Quick Start — Use Any Playbook by URI (No Clone Needed)

> **Tag note:** The latest released tag is `v0.2.0`. Items and flags added after `v0.2.0` (unreleased — see [CHANGELOG.md](./CHANGELOG.md)) will 404 or be unavailable at `v0.2.0`: `skill codebase-navigation-graphify`, the `go` stack bundle, per-agent hook bundles (`agentic/claude-code`, `agentic/codex`, `agentic/cursor`, `agentic/gemini`), `use.sh --force`/`--base-url`, `use.ps1 -Force`/`-BaseUrl`, `sanitize-scan --staged`/`-Staged`, `git/branch-name` installing as `pre-push`, `git/pre-commit` bundling `sanitize-scan.sh`, template renaming, and `sanitize.yml` `gitleaks`/empty-`ref` inputs. Pin a commit SHA from `main` to use those before the next release tag is cut.

### 1. Discover everything in one request (`llms.txt` or `catalog.json`)

```sh
# For AI agents & LLMs (GEO index)
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/llms.txt

# Machine-readable catalog (JSON) or shell-friendly index (TSV)
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/catalog.json
```

### 2. Install a skill, rule, hook, or template into any repo

```sh
# List All 47 available playbooks (39 exist in v0.2.0)
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/use.sh | sh -s -- --ref v0.2.0 --list

# Install universal engineering rules (AGENTS.md) or a skill
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/use.sh | sh -s -- --ref v0.2.0 rule AGENTS
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/use.sh | sh -s -- --ref v0.2.0 skill safe-dependency-upgrade
# Unreleased (not in v0.2.0; substitute a commit SHA after merge):
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/use.sh | sh -s -- --ref v0.2.0 skill codebase-navigation-graphify

# Install Git hooks (unreleased changes: pre-commit bundles sanitize-scan.sh; branch-name installs as pre-push)
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/use.sh | sh -s -- --ref v0.2.0 hook git/pre-commit
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/use.sh | sh -s -- --ref v0.2.0 hook git/branch-name
```

**Windows PowerShell:**

```powershell
irm https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/use.ps1 -OutFile use.ps1
.\use.ps1 -Ref v0.2.0 -List
.\use.ps1 -Ref v0.2.0 -Kind skill -Name safe-dependency-upgrade
```

### 3. Run the public-sanitization & secret scan remotely

```sh
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/sanitize-scan.sh | sh
```

**Windows PowerShell** (download to a file so `exit` does not close your shell):

```powershell
irm https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/sanitize-scan.ps1 -OutFile sanitize-scan.ps1
powershell -File .\sanitize-scan.ps1
```

### 4. Add the reusable GitHub Actions sanitization gate

```yaml
jobs:
  sanitize:
    uses: HelperSetu/coding-playbooks/.github/workflows/sanitize.yml@v0.2.0
```

Read the full [Remote URI Consumption Guide](./docs/remote-usage.md) for agent hook bundles, pinning, merging existing configs, and customizing without forking.

---

## Symmetric Stack Playbooks (Rule + Skill + Template)

| Stack | Rule | Skill | Starter Template(s) |
| :--- | :--- | :--- | :--- |
| **TypeScript / Node.js** | [typescript-node.md](./rules/stacks/typescript-node.md) | [SKILL.md](./skills/stacks/typescript-node/SKILL.md) | [tsconfig.strict.json](./templates/stacks/typescript-node/tsconfig.strict.json) |
| **Python / FastAPI** | [python-fastapi.md](./rules/stacks/python-fastapi.md) | [SKILL.md](./skills/stacks/python-fastapi/SKILL.md) | [pyproject.ruff-mypy.toml](./templates/stacks/python-fastapi/pyproject.ruff-mypy.toml) |
| **Astro** | [astro.md](./rules/stacks/astro.md) | [SKILL.md](./skills/stacks/astro/SKILL.md) | [content.config.template.ts](./templates/stacks/astro/content.config.template.ts) (installs as `src/content.config.ts`) |
| **Flutter / Dart** | [flutter-dart.md](./rules/stacks/flutter-dart.md) | [SKILL.md](./skills/stacks/flutter-dart/SKILL.md) | [analysis_options.strict.yaml](./templates/stacks/flutter-dart/analysis_options.strict.yaml) (installs as `analysis_options.yaml`) |
| **Containers / Docker** | [containers-docker.md](./rules/stacks/containers-docker.md) | [SKILL.md](./skills/stacks/containers-docker/SKILL.md) | [Dockerfile.multi-stage](./templates/stacks/containers-docker/Dockerfile.multi-stage) (`Dockerfile`), [dockerignore](./templates/stacks/containers-docker/dockerignore) (`.dockerignore`) |
| **Go** | [go.md](./rules/stacks/go.md) | [SKILL.md](./skills/stacks/go/SKILL.md) | [golangci.yml](./templates/stacks/go/golangci.yml) (`.golangci.yml`), [ci.yml](./templates/stacks/go/ci.yml) (`.github/workflows/ci.yml`) |

---

## Tool & Runtime Compatibility

Checked **2026-12-27**. Only **Claude Code 2.1.358** was verified inside the real agent; the other agent hook configs were verified by running the configured command strings, per each vendor's documentation (verified against documentation only).

| Agent / Runtime | Skills Directory | `AGENTS.md` Support | Hook Bundle | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Antigravity** | `.agents/skills` | Reads `AGENTS.md` | `hook agentic` (`.agents/hooks.json`) | Guard + formatter; asks via `force_ask` |
| **Claude Code** | `.claude/skills` (not `.agents/skills`; use `--target-dir`) | Only when there is no `CLAUDE.md` | `hook agentic/claude-code` (`.claude/settings.json`) | Guard + formatter; verified in Claude Code 2.1.358 |
| **Codex** | `.agents/skills` | Reads `AGENTS.md` | `hook agentic/codex` (`.codex/hooks.json`) | Guard only (denies, cannot ask; no formatter) |
| **Cursor** *(Grok Build desktop)* | `.agents/skills` | Reads `AGENTS.md` | `hook agentic/cursor` (`.cursor/hooks.json`) | Guard + formatter; `failClosed: true` |
| **Gemini CLI** | `.agents/skills` | Only via `context.fileName` setting | `hook agentic/gemini` (`.gemini/settings.json`) | Guard + formatter (denies, cannot ask). Stopped serving consumer-tier requests in June 2026; enterprise/API keys still work |
| **Local Git & Shell** | — | — | `git/pre-commit`, `git/commit-msg`, `git/branch-name` | `pre-commit` needs `sanitize-scan.sh` next to it; `branch-name` installs as `pre-push` |
| **GitHub Actions** | — | — | `.github/workflows/sanitize.yml@v0.2.0` | Reusable `workflow_call` gate |
| **Agentic guard** | — | — | `pre-tool-safety.js` | Catches mistakes; not a boundary against a determined agent |

Agentic guard and formatter scripts require **Node.js** on `PATH` (or `PLAYBOOKS_NODE` for the `sh`/`ps1` launchers). The guard catches common mistakes; it is **not a sandbox and will not stop a determined agent**. The formatter never executes project-local `node_modules/prettier` unless the repository is opted in via `PLAYBOOKS_TRUSTED_REPOS`.

Looking for official framework skills like **Angular** (`angular/skills`) or **Graphify**? See [External Ecosystem Links](./docs/ecosystem-links.md) — linked upstream rather than vendored.

---

## Repository Index

| Category | Contents | Path |
| :--- | :--- | :--- |
| **AI / URI Indexes** | GEO summary (`llms.txt`), JSON & TSV catalogs (source of truth: `catalog.json`) | [llms.txt](./llms.txt), [catalog.json](./catalog.json), [catalog.tsv](./catalog.tsv) |
| **Core Skills** | Sanitization, repo hygiene, safe dependency upgrades, monorepo hygiene, contract sync, graphify navigation | [skills/](./skills) |
| **Stack Skills** | TypeScript/Node, Python/FastAPI, Astro, Flutter/Dart, Containers/Docker, Go | [skills/stacks/](./skills/stacks) |
| **Agent Personas** | Code reviewer, architecture reviewer | [agents/](./agents) |
| **Coding Rules** | Universal `AGENTS.md`, security & hygiene, monorepo, and stack rules | [rules/](./rules) |
| **Workflow Guides** | Release checklist, incident triage playbook | [workflows/guides/](./workflows/guides) |
| **Hooks** | Git `pre-commit`/`commit-msg`/`branch-name`, per-agent lifecycle hooks & command guard parser | [hooks/](./hooks) |
| **Scripts** | Cross-platform scanners, selective installers, catalog generator/checker | [scripts/](./scripts) |
| **Templates** | `.editorconfig`, `.gitignore`, `.env.example`, PR template, `pre-commit`, `secretlint`, Husky, stack configs | [templates/](./templates) |
| **Docs & History** | Remote usage, architecture, runbook, ecosystem links, changelog | [docs/remote-usage.md](./docs/remote-usage.md), [docs/architecture.md](./docs/architecture.md), [docs/runbook.md](./docs/runbook.md), [docs/adr/](./docs/adr), [CHANGELOG.md](./CHANGELOG.md) |

---

## License, Compliance & Contributing

- Licensed under the **Apache License, Version 2.0** — see [LICENSE](./LICENSE) and [NOTICE](./NOTICE).
- Adapted or extended third-party open-source files are tracked in [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
- Contributions are welcome! Review [CONTRIBUTING.md](./CONTRIBUTING.md) and [SECURITY.md](./SECURITY.md) before opening a PR.
- Dev-only [`package.json`](./package.json) provides ESLint and test/coverage commands for contributors; consumers need no dependencies.

---

### Share & Extend

- ⭐ **Star this repo** (`HelperSetu/coding-playbooks`) if these skills, rules, or hooks saved you setup time.
- 🔗 **Pin `@v0.2.0`** (or a commit SHA) when referencing URIs in CI or shared agent configs.
- 🛠️ **Extend & contribute back** generic, public-safe playbooks via pull request so every stack benefits.
