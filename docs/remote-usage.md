# Remote URI Consumption Guide

`coding-playbooks` is designed so any project, CI pipeline, developer shell, or
agentic coding tool can fetch, invoke, or extend individual files **by URI** without
cloning the entire repository.

> **Supply-chain tip:** Replace `main` with a pinned release tag (e.g., `v0.2.0`)
> or a full 40-character commit SHA whenever stability and integrity matter.

---

## 1. Machine-Readable & AI Discovery (`llms.txt` & `catalog.json`)

Fetch the GEO summary or catalog index to discover all available skills, agents,
rules, workflows, hooks, scripts, and templates along with their raw paths:

```sh
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/llms.txt
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/catalog.json
```

---

## 2. Direct Raw Content URIs (Agentic Prompts, Skills, Rules, Templates)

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

Instead of cloning the repository, run the lightweight fetcher to install a single
skill, agent, hook, or template into your local workspace:

### POSIX Shell (`sh` / `bash` / `zsh`)

```sh
# List all items in the remote catalog
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/use.sh | sh -s -- --ref v0.2.0 --list

# Install a core or stack skill into .agents/skills/
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/use.sh | sh -s -- --ref v0.2.0 skill safe-dependency-upgrade
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/use.sh | sh -s -- --ref v0.2.0 skill stacks/typescript-node

# Install Git hooks into .git/hooks/
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/use.sh | sh -s -- --ref v0.2.0 hook git/pre-commit
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/use.sh | sh -s -- --ref v0.2.0 hook git/branch-name
```

### Windows PowerShell

```powershell
# Download once, inspect, and run
irm https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/use.ps1 -OutFile use.ps1
.\use.ps1 -Ref v0.2.0 -List
.\use.ps1 -Ref v0.2.0 -Kind skill -Name safe-dependency-upgrade
```

---

## 4. Direct Remote Script Invocation (Zero Local Files)

Run the repository sanitization check in any project directory without copying
scripts into your codebase:

### POSIX Shell

```sh
curl -fsSL https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/sanitize-scan.sh | sh
```

### PowerShell

```powershell
$script = Invoke-RestMethod -Uri 'https://raw.githubusercontent.com/HelperSetu/coding-playbooks/v0.2.0/scripts/sanitize-scan.ps1'
& ([scriptblock]::Create($script))
```

---

## 5. GitHub Actions Reusable Workflow (`workflow_call`)

Invoke the sanitization gate directly from another repository's `.github/workflows/*.yml`:

```yaml
name: Sanitization Gate
on: [pull_request, push]

jobs:
  sanitize:
    uses: HelperSetu/coding-playbooks/.github/workflows/sanitize.yml@v0.2.0
    with:
      extra-forbidden-patterns: ""
```

---

## 6. Extending Without Forking

You can extend remote playbooks locally while keeping upstream files untouched:

1. **Extend Rules**: Import or concatenate `rules/AGENTS.md` into your project's
   `AGENTS.md` and append project-specific sections below an `<!-- local-extensions -->` marker.
2. **Extend Workflows**: Wrap the reusable GitHub Actions workflow (`workflow_call`)
   and add repo-specific jobs before or after it.
3. **Extend Sanitization**: Add a `.sanitizeignore` or `.sanitize-patterns` file in your
   project root; `sanitize-scan.sh` / `sanitize-scan.ps1` automatically pick them up.
4. **External Ecosystem Skills**: See [docs/ecosystem-links.md](./ecosystem-links.md) for
   official framework toolkits linked upstream (Angular, Graphify).

---

Useful? Star [HelperSetu/coding-playbooks](https://github.com/HelperSetu/coding-playbooks) on GitHub to keep track of new playbooks and updates.
