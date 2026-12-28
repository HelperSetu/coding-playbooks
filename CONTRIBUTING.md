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
sh ./scripts/sanitize-scan.sh .
```

The scanner has no built-in self-exclusions and exits `0` when clean, `1` on
findings, or `2` if it could not complete. Any regex added to
`scripts/sanitize-scan.sh` and `scripts/sanitize-scan.ps1` (or `.sanitize-patterns`)
must be valid in **both POSIX ERE and .NET regex**.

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

- **No consumer dependencies**: Consumers must be able to fetch and use playbooks
  without installing npm or Python packages. The root `package.json` is strictly
  for repository development, linting, tests, and coverage.
- **Relative links only**: Inside documentation and playbooks, link repository files
  with relative paths (`./scripts/...`, `./docs/...`).
- **Keep `catalog.json` as the source of truth**: Whenever adding, renaming, or
  removing an item under `agents/`, `hooks/`, `rules/`, `skills/`, `templates/`, or
  `workflows/`, update `catalog.json` and run:
  ```sh
  node scripts/catalog.mjs --write
  node scripts/catalog.mjs --check
  ```
  `--write` regenerates `catalog.tsv` and every `rawUrl` field. `--check` verifies
  file existence, safe paths, catalog parity, `plugin.json` version parity,
  `CHANGELOG.md` section presence, relative links, raw URLs, pinned versions, and
  catalog counts in docs.
- **Pin published refs**: Docs (outside `docs/adr/` and `CHANGELOG.md`) must pin the
  current release tag (`v0.2.0`).
- **Immutability for remote consumers**: Breaking changes to published paths or
  contracts should ship under a new release tag (`vX.Y.Z`).

## 4. Verification & Coverage Floors

Run the applicable checks locally before opening a PR:

```sh
npm run lint                  # ESLint (--max-warnings=0)
npm run catalog               # node scripts/catalog.mjs --check
npm test                      # node:test + Python unittest
npm run coverage              # JS coverage (95% lines, 85% branches, 85% functions)
sh tests/shell-coverage.sh    # Shell coverage via kcov on Linux (90% lines)
node tests/ps-coverage.mjs    # PowerShell coverage via line tracing (90% lines)
sh ./scripts/sanitize-scan.sh .
```

Coverage floors for this repository:

- JavaScript: **95% lines** (85% branches, 85% functions — enforced in `package.json`)
- Shell (`scripts/`, `hooks/`, `templates/`): **90% lines** (`kcov`, Linux)
- PowerShell: **90% lines** (`tests/ps-coverage.mjs`)
- Python (`skills/safe-dependency-upgrade/scripts/`): **90%** (`coverage report --fail-under=90` in `.github/workflows/ci.yml`)
