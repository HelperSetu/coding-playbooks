# Coding Playbooks — Portable Agent Skills, `AGENTS.md` Rules, Git Hooks & Dev Workflows

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](./LICENSE)
[![AI Discovery: llms.txt](https://img.shields.io/badge/GEO-llms.txt-informational.svg)](./llms.txt)
[![Catalog: JSON & TSV](https://img.shields.io/badge/URI_Catalog-catalog.json-brightgreen.svg)](./catalog.json)

**Stop rewriting the same AI coding rules, review prompts, pre-commit secret scanners, and CI checks in every repo.**

`coding-playbooks` is an open-source, **language-agnostic, runtime-agnostic, and tool-agnostic** library of reusable **Agent Skills (`SKILL.md`)**, **universal engineering rules (`AGENTS.md`)**, **agent personas**, **Git & lifecycle hooks**, **CI workflows**, and **project templates** for both agentic and non-agentic software development.

Every file is **directly addressable by URI**—fetch, execute, or extend individual playbooks over HTTPS without cloning the repository.

> **Find this useful?** ⭐ [**Star `HelperSetu/coding-playbooks` on GitHub**](https://github.com/HelperSetu/coding-playbooks) to bookmark it for your team and help other builders discover portable, open-source playbooks!

---

## Why Use `coding-playbooks`?

- **Zero-clone remote consumption**: Reference any `.md` file, script, Git hook, or GitHub Actions `workflow_call` by pinned tag URI (e.g., `@v0.1.1`).
- **Works across AI & human workflows**: Compatible with **Antigravity, Codex, Claude Code, Cursor, Gemini CLI**, and standard **POSIX `sh`, PowerShell, Git, and GitHub Actions**.
- **Public-safe & compliance-first**: Built-in secret/path sanitization scanners and strict **Apache-2.0** + `THIRD_PARTY_NOTICES.md` attribution hygiene.
- **Extend without forking**: Compose remote rules, override patterns with `.sanitize-patterns` / `.sanitizeignore`, or wrap reusable CI gates.

---

## Quick Start — Use Any Playbook by URI (No Clone Needed)

### 1. Discover everything in one request (`llms.txt` or `catalog.json`)

```sh
# For AI agents & LLMs (GEO index)
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.1.1/llms.txt

# Machine-readable catalog (JSON) or shell-friendly index (TSV)
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.1.1/catalog.json
```

### 2. Install a single skill, rule, agent, or hook into any repo

```sh
# List all available playbooks
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.1.1/scripts/use.sh | sh -s -- --ref v0.1.1 --list

# Drop universal engineering rules (AGENTS.md) into your current repo
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.1.1/scripts/use.sh | sh -s -- --ref v0.1.1 rule AGENTS

# Install a skill into .agents/skills/ or a pre-commit secret guard into .git/hooks/
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.1.1/scripts/use.sh | sh -s -- --ref v0.1.1 skill public-sanitization
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.1.1/scripts/use.sh | sh -s -- --ref v0.1.1 hook git/pre-commit
```

**Windows PowerShell:**

```powershell
irm https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.1.1/scripts/use.ps1 -OutFile use.ps1
.\use.ps1 -Ref v0.1.1 -List
.\use.ps1 -Ref v0.1.1 -Kind skill -Name public-sanitization
```

### 3. Run the public-sanitization & secret scan remotely

```sh
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.1.1/scripts/sanitize-scan.sh | sh
```

### 4. Add the reusable GitHub Actions sanitization gate

```yaml
jobs:
  sanitize:
    uses: HelperSetu/coding-playbooks/.github/workflows/sanitize.yml@v0.1.1
```

Read the full [Remote URI Consumption & Extension Guide](./docs/remote-usage.md) for pinning, printing, and customizing without forking.

---

## Tool & Runtime Compatibility

| Ecosystem / Runtime | Supported Assets | How It Integrates |
| :--- | :--- | :--- |
| **Antigravity / `.agents` standard** | `plugin.json`, `skills/*/SKILL.md`, `agents/*.md`, `rules/`, `hooks/agentic/` | Install via `use.sh`/`use.ps1` into `.agents/` or load as a plugin |
| **Codex / Claude Code / Cursor / Gemini CLI** | `rules/AGENTS.md`, `skills/*/SKILL.md`, `agents/*.md` | Fetch raw Markdown URIs or drop into project root / config dirs |
| **Local Git & Shell (`sh` / PowerShell)** | `hooks/git/*`, `scripts/*` | Zero third-party dependencies; works with `git`, `curl`, `awk`, `pwsh` |
| **GitHub Actions CI/CD** | `.github/workflows/sanitize.yml` | Invoke directly with `uses: ...@v0.1.1` (`workflow_call`) |

---

## Repository Index

| Category | Contents | Path |
| :--- | :--- | :--- |
| **AI / URI Indexes** | GEO summary (`llms.txt`), JSON & TSV catalogs | [llms.txt](./llms.txt), [catalog.json](./catalog.json), [catalog.tsv](./catalog.tsv) |
| **Agent Skills** | Pre-publish sanitization audit, repo & PR hygiene | [skills/](./skills) |
| **Agent Personas** | Code reviewer, architecture reviewer | [agents/](./agents) |
| **Coding Rules** | Universal `AGENTS.md`, security & hygiene baseline | [rules/](./rules) |
| **Workflow Guides** | Release checklist, incident triage playbook | [workflows/guides/](./workflows/guides) |
| **Hooks** | Git `pre-commit`/`commit-msg`, agentic `PreToolUse` guard | [hooks/](./hooks) |
| **Scripts** | Cross-platform scanners & selective remote installers | [scripts/](./scripts) |
| **Templates** | `.editorconfig`, `.gitignore`, `.env.example`, PR template | [templates/](./templates) |

---

## License, Compliance & Contributing

- Licensed under the **Apache License, Version 2.0** — see [LICENSE](./LICENSE) and [NOTICE](./NOTICE).
- Adapted or extended third-party open-source files are tracked in [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
- Contributions are welcome! Review [CONTRIBUTING.md](./CONTRIBUTING.md) and [SECURITY.md](./SECURITY.md) before opening a PR.

---

### Share & Extend

- ⭐ **Star this repo** (`HelperSetu/coding-playbooks`) if these skills, rules, or hooks saved you setup time.
- 🔗 **Pin `@v0.1.1`** (or a commit SHA) when referencing URIs in CI or shared agent configs.
- 🛠️ **Extend & contribute back** generic, public-safe playbooks via pull request so every stack benefits.
