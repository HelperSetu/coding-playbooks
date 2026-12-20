# coding-playbooks

A public, language-agnostic, runtime-agnostic, and tool-agnostic library of reusable
**skills, agent personas, engineering rules, lifecycle & Git hooks, workflows, scripts,
and project templates** for both agentic and non-agentic software engineering.

Built for two usage modes:
1. **Direct URI consumption** — fetch, run, or compose any single `.md`, script, hook,
   or CI workflow remotely by URL without cloning the repository.
2. **Local / workspace integration** — install or adapt selected playbooks into any
   editor, agent runtime, Git hook directory, or CI pipeline.

---

## Repository Layout

```text
coding-playbooks/
├── catalog.json                  # Machine-readable index with raw URIs
├── plugin.json                   # Optional plugin manifest for compatible runtimes
├── LICENSE                       # Apache License 2.0
├── NOTICE                        # Copyright and attribution notice
├── THIRD_PARTY_NOTICES.md        # Upstream open-source attribution ledger
├── CONTRIBUTING.md               # Public-safety, sanitization, and IP rules
├── SECURITY.md                   # Security & pinned-URI guidance
├── .github/workflows/
│   ├── sanitize.yml              # Reusable (workflow_call) + self-check CI gate
│   └── validate-catalog.yml      # Validates catalog.json paths and metadata
├── docs/
│   └── remote-usage.md           # URI invocation, pinning, and extension guide
├── skills/                       # Portable Agent Skills (SKILL.md + helpers)
│   ├── public-sanitization/
│   └── repo-hygiene/
├── agents/                       # Portable agent role personas (.md)
│   ├── code-reviewer.md
│   └── architecture-reviewer.md
├── rules/                        # Universal coding & security guidelines
│   ├── AGENTS.md
│   └── security-and-hygiene.md
├── workflows/guides/             # Step-by-step operational playbooks
│   ├── release-checklist.md
│   └── incident-triage.md
├── hooks/
│   ├── git/                      # Standard POSIX Git hooks (pre-commit, commit-msg)
│   └── agentic/                  # Portable lifecycle hooks.json template + guards
├── scripts/                      # Zero-dependency cross-platform CLIs
│   ├── sanitize-scan.sh          # POSIX sh sanitization & secret-hygiene scanner
│   ├── sanitize-scan.ps1         # PowerShell sanitization & secret-hygiene scanner
│   ├── use.sh                    # Selective remote fetcher/installer (POSIX sh)
│   └── use.ps1                   # Selective remote fetcher/installer (PowerShell)
└── templates/                    # Stack-agnostic repo starter files
    ├── editorconfig
    ├── gitignore.common
    ├── env.example.template
    └── pull_request_template.md
```

---

## Quick Start (Remote by URI — No Clone Required)

Read [docs/remote-usage.md](./docs/remote-usage.md) for all remote patterns, or try:

- **Discover available items**:
  ```sh
  curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.1.0/catalog.json
  ```
- **Run the sanitization scan remotely in any repo**:
  ```sh
  curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.1.0/scripts/sanitize-scan.sh | sh
  ```
- **Install a single skill or hook into your current project**:
  ```sh
  curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.1.0/scripts/use.sh | sh -s -- --ref v0.1.0 skill public-sanitization
  ```
- **Call the sanitization CI gate from any GitHub Actions workflow**:
  ```yaml
  jobs:
    sanitize:
      uses: HelperSetu/coding-playbooks/.github/workflows/sanitize.yml@v0.1.0
  ```

---

## Tool & Runtime Compatibility

- **Agentic tools**: Follows open Markdown/YAML conventions (`AGENTS.md`,
  `skills/<name>/SKILL.md`, `agents/<name>.md`, `hooks.json`, `plugin.json`) so
  assets work with Antigravity, Codex, Claude Code, Cursor, Gemini CLI, or any
  custom prompt runner that fetches Markdown via HTTP.
- **Non-agentic workflows**: Git hooks use standard POSIX `sh` + `git`; automation
  scripts provide both POSIX `sh` and Windows PowerShell parity with zero third-party
  runtime dependencies.

---

## License & Attribution

- Licensed under the **Apache License, Version 2.0** — see [LICENSE](./LICENSE) and
  [NOTICE](./NOTICE).
- Any upstream open-source files adapted or extended here are documented in
  [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
- Contributors must follow the sanitization and IP rules in
  [CONTRIBUTING.md](./CONTRIBUTING.md) so no internal paths, credentials, project
  jargon, or unlicensed code ever enters this public repository.
