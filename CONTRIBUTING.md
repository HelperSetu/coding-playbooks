# Contributing to `coding-playbooks`

Thank you for helping grow a clean, portable, tool-agnostic library of coding
skills, agent personas, rules, hooks, workflows, and templates.

## 1. Public-Safety & Sanitization Policy (Mandatory)

Everything committed to this repository is public and must remain safe to share
and reuse across any team, machine, or stack. Never include:

- **Local filesystem paths** (e.g., `/Users/<name>/...`, `/home/<name>/...`,
  `C:\Users\<name>\...`, or workspace-specific absolute paths)
- **Credentials or secrets** (API keys, tokens, passwords, private keys, `.env` values)
- **Internal identifiers** (private repository names, internal hostnames/IPs,
  internal service names, internal environment variable names, or proprietary jargon)
- **Personal information** (personal email addresses, machine hostnames, internal handles)

Use placeholders such as `<workspace>`, `<repo-url>`, `<user>`, and `$WORKSPACE_ROOT`
in documentation and examples, and run the sanitization scanner before committing:

```sh
sh ./scripts/sanitize-scan.sh
```

## 2. Licensing & Intellectual Property Compliance

- **Original or properly licensed only**: Every contribution must be either your
  original work or derived from an explicit compatible open-source license
  (`MIT`, `BSD-2/3-Clause`, `ISC`, `Apache-2.0`) with full attribution logged in
  `THIRD_PARTY_NOTICES.md` and `NOTICE`.
- **No unlicensed copy-paste or rewording**: Do not copy or lightly paraphrase
  proprietary, NDA-covered, or unlicensed snippets.
- **No trademark misuse**: Reference third-party CLIs/tools only descriptively; do not
  imply endorsement.
- **Apache-2.0 contribution terms**: Contributions submitted to this repository are
  licensed under the terms of `LICENSE` (Apache-2.0).

## 3. Portability & Tool-Agnostic Authoring Guidelines

- **No runtime lock-in**: Keep core skills, rules, agents, and guides focused on
  standard Markdown, POSIX `sh`, PowerShell, Git, and open specifications rather than
  proprietary tool internals.
- **Relative links only**: Inside a skill or playbook directory, link helper files
  with relative paths (`./scripts/...`, `./references/...`).
- **Update `catalog.json`, `catalog.tsv`, and `llms.txt`**: Whenever adding, renaming,
  or removing an item, update `catalog.json`, `catalog.tsv`, and `llms.txt` so remote URI
  consumers and AI/search indexes stay in sync.
- **Immutability for remote consumers**: Breaking changes to published paths or
  contracts should ship under a new release tag (`vX.Y.Z`).
