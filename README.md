# Coding Playbooks — Portable Agent Skills, `AGENTS.md` Rules, Git Hooks & Dev Workflows

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](./LICENSE)
[![AI Discovery: llms.txt](https://img.shields.io/badge/GEO-llms.txt-informational.svg)](./llms.txt)
[![Catalog: JSON & TSV](https://img.shields.io/badge/URI_Catalog-catalog.json-brightgreen.svg)](./catalog.json)

**Stop rewriting the same AI coding rules, review prompts, pre-commit secret scanners, stack baselines, and CI checks in every repo.**

`coding-playbooks` is an open-source, **language-agnostic, runtime-agnostic, and tool-agnostic** library of reusable **Agent Skills (`SKILL.md`)**, **universal & stack-specific engineering rules (`AGENTS.md`)**, **agent personas**, **Git & lifecycle hooks**, **CI workflows**, and **project templates** for both agentic and non-agentic software development.

Every file is **directly addressable by URI**—fetch, execute, or extend individual playbooks over HTTPS without cloning the repository.

> **Find this useful?** ⭐ [**Star `HelperSetu/coding-playbooks` on GitHub**](https://github.com/HelperSetu/coding-playbooks) to bookmark it for your team and help other builders discover portable, open-source playbooks!

---

## Why Use `coding-playbooks`?

- **Zero-clone remote consumption**: Reference any `.md` file, script, Git hook, or GitHub Actions `workflow_call` by pinned tag URI (e.g., `@v0.2.0`).
- **Works across AI & human workflows**: Compatible with **Antigravity, Codex, Claude Code, Cursor, Gemini CLI**, and standard **POSIX `sh`, PowerShell, Node.js, Python, Git, and GitHub Actions**.
- **Symmetric stack bundles**: Every included stack (`typescript-node`, `python-fastapi`, `astro`, `flutter-dart`, `containers-docker`) ships a matched **Rule + Skill + Template** trio.
- **Public-safe & compliance-first**: Built-in secret/path sanitization scanners and strict **Apache-2.0** + `THIRD_PARTY_NOTICES.md` attribution hygiene.
- **Extend without forking**: Compose remote rules, override patterns with `.sanitize-patterns` / `.sanitizeignore`, or wrap reusable CI gates.

---

## Quick Start — Use Any Playbook by URI (No Clone Needed)

### 1. Discover everything in one request (`llms.txt` or `catalog.json`)

```sh
# For AI agents & LLMs (GEO index)
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/llms.txt

# Machine-readable catalog (JSON) or shell-friendly index (TSV)
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/catalog.json
```

### 2. Install a single skill, rule, agent, hook, or template into any repo

```sh
# List all 39 available playbooks
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/use.sh | sh -s -- --ref v0.2.0 --list

# Drop universal engineering rules (AGENTS.md) or a stack skill into your repo
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/use.sh | sh -s -- --ref v0.2.0 rule AGENTS
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/use.sh | sh -s -- --ref v0.2.0 skill safe-dependency-upgrade
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/use.sh | sh -s -- --ref v0.2.0 skill stacks/python-fastapi

# Install Git hooks (secret guard + branch-name check)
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

### 4. Add the reusable GitHub Actions sanitization gate

```yaml
jobs:
  sanitize:
    uses: HelperSetu/coding-playbooks/.github/workflows/sanitize.yml@v0.2.0
```

Read the full [Remote URI Consumption & Extension Guide](./docs/remote-usage.md) for pinning, printing, and customizing without forking.

---

## Symmetric Stack Playbooks (Rule + Skill + Template)

| Stack | Rule | Skill | Starter Template(s) |
| :--- | :--- | :--- | :--- |
| **TypeScript / Node.js** | [typescript-node.md](./rules/stacks/typescript-node.md) | [SKILL.md](./skills/stacks/typescript-node/SKILL.md) | [tsconfig.strict.json](./templates/stacks/typescript-node/tsconfig.strict.json) |
| **Python / FastAPI** | [python-fastapi.md](./rules/stacks/python-fastapi.md) | [SKILL.md](./skills/stacks/python-fastapi/SKILL.md) | [pyproject.ruff-mypy.toml](./templates/stacks/python-fastapi/pyproject.ruff-mypy.toml) |
| **Astro** | [astro.md](./rules/stacks/astro.md) | [SKILL.md](./skills/stacks/astro/SKILL.md) | [content.config.template.ts](./templates/stacks/astro/content.config.template.ts) |
| **Flutter / Dart** | [flutter-dart.md](./rules/stacks/flutter-dart.md) | [SKILL.md](./skills/stacks/flutter-dart/SKILL.md) | [analysis_options.strict.yaml](./templates/stacks/flutter-dart/analysis_options.strict.yaml) |
| **Containers / Docker** | [containers-docker.md](./rules/stacks/containers-docker.md) | [SKILL.md](./skills/stacks/containers-docker/SKILL.md) | [Dockerfile.multi-stage](./templates/stacks/containers-docker/Dockerfile.multi-stage), [dockerignore](./templates/stacks/containers-docker/dockerignore) |

---

## Tool & Runtime Compatibility

| Ecosystem / Runtime | Supported Assets | How It Integrates |
| :--- | :--- | :--- |
| **Antigravity / `.agents` standard** | `plugin.json`, `skills/*/SKILL.md`, `agents/*.md`, `rules/`, `hooks/agentic/` | Install via `use.sh`/`use.ps1` into `.agents/` or load as a plugin |
| **Codex / Claude Code / Cursor / Gemini CLI** | `rules/AGENTS.md`, `skills/*/SKILL.md`, `agents/*.md` | Fetch raw Markdown URIs or drop into project root / config dirs |
| **Local Git & Shell (`sh` / PowerShell / Node)** | `hooks/git/*`, `scripts/*`, `hooks/agentic/scripts/*` | Zero third-party dependencies; works with `git`, `curl`, `awk`, `pwsh`, `node` |
| **GitHub Actions CI/CD** | `.github/workflows/sanitize.yml` | Invoke directly with `uses: ...@v0.2.0` (`workflow_call`) |

Looking for official framework skills like **Angular** (`angular/skills`) or **Graphify**? See [External Ecosystem Links](./docs/ecosystem-links.md) — linked upstream rather than vendored.

---

## Repository Index

| Category | Contents | Path |
| :--- | :--- | :--- |
| **AI / URI Indexes** | GEO summary (`llms.txt`), JSON & TSV catalogs | [llms.txt](./llms.txt), [catalog.json](./catalog.json), [catalog.tsv](./catalog.tsv) |
| **Core Skills** | Sanitization audit, repo hygiene, safe dependency upgrades, monorepo hygiene, contract sync | [skills/](./skills) |
| **Stack Skills** | TypeScript/Node, Python/FastAPI, Astro, Flutter/Dart, Containers/Docker | [skills/stacks/](./skills/stacks) |
| **Agent Personas** | Code reviewer, architecture reviewer | [agents/](./agents) |
| **Coding Rules** | Universal `AGENTS.md`, security & hygiene, monorepo, and stack rules | [rules/](./rules) |
| **Workflow Guides** | Release checklist, incident triage playbook | [workflows/guides/](./workflows/guides) |
| **Hooks** | Git `pre-commit`/`commit-msg`/`branch-name`, unified agentic `hooks.json` | [hooks/](./hooks) |
| **Scripts** | Cross-platform scanners & selective remote installers | [scripts/](./scripts) |
| **Templates** | `.editorconfig`, `.gitignore`, `.env.example`, PR template, `pre-commit`, `secretlint`, Husky, stack configs | [templates/](./templates) |

---

## License, Compliance & Contributing

- Licensed under the **Apache License, Version 2.0** — see [LICENSE](./LICENSE) and [NOTICE](./NOTICE).
- Adapted or extended third-party open-source files are tracked in [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
- Contributions are welcome! Review [CONTRIBUTING.md](./CONTRIBUTING.md) and [SECURITY.md](./SECURITY.md) before opening a PR.

---

### Share & Extend

- ⭐ **Star this repo** (`HelperSetu/coding-playbooks`) if these skills, rules, or hooks saved you setup time.
- 🔗 **Pin `@v0.2.0`** (or a commit SHA) when referencing URIs in CI or shared agent configs.
- 🛠️ **Extend & contribute back** generic, public-safe playbooks via pull request so every stack benefits.
