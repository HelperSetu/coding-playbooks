# Security Policy

## Reporting a Vulnerability or Sensitive Data Leak

If you discover a security issue, unsafe script behavior, or an accidental leak
of sensitive data in this public repository:

1. **Do not** open a public issue containing exploit details or exposed secrets.
2. Report it privately via GitHub Security Advisories on this repository
   (`Security` -> `Advisories` -> `Report a vulnerability`).

## Supported Versions

| Version | Supported |
| :--- | :--- |
| `0.2.x` | Yes |
| `0.1.x` | No — upgrade to `v0.2.0` |

## Scope

In scope for this repository's security policy:

- Sanitization scanners (`scripts/sanitize-scan.sh`, `scripts/sanitize-scan.ps1`).
- Selective remote installers (`scripts/use.sh`, `scripts/use.ps1`) and catalog validation (`scripts/catalog.mjs`).
- Git hooks (`hooks/git/*`) and agentic lifecycle hooks (`hooks/agentic/**`).
- Reusable CI workflows (`.github/workflows/sanitize.yml`).
- Bundled audit scripts (`skills/safe-dependency-upgrade/scripts/*.py`).
- Any accidental secret, credential, or private-data leak committed to this repository.

Out of scope:

- Third-party tools and repositories linked from [docs/ecosystem-links.md](./docs/ecosystem-links.md) — report issues directly to their upstream maintainers.
- Vulnerabilities introduced by a consumer's custom `.sanitize-patterns`, `.sanitizeignore`, or local modifications.

## What the Scanner and Guard Do Not Protect Against

### Sanitization scanner (`sanitize-scan.sh` / `sanitize-scan.ps1`)

- It is a **regex- and filename-based hygiene check**, not a full secret scanner or data-loss-prevention system. Pair it with dedicated tools such as `gitleaks` or `secretlint`.
- It does not scan Git commit history (only the working tree or `--staged` index). Previously committed secrets remain exposed until rotated and purged from history.
- Deliberately split, encoded (e.g., base64), compressed, encrypted, or unknown-format credentials will not match built-in patterns.
- Lines containing the inline marker `sanitize:allow` are skipped; misuse can hide real secrets.
- Entries in `.sanitizeignore` bypass scanning for matching paths.
- `.sanitizeignore`, `.sanitize-patterns`, the allow marker and any gitleaks configuration are read from the repository being scanned, so a pull request can change what its own gate checks. Require review for changes to them.

### Agentic command guard (`hooks/agentic/scripts/pre-tool-safety.js`)

- It is a **safety net that catches common mistakes, not a sandbox or a boundary against a determined agent**.
- Deliberately obfuscated commands (built from variables, decoded at runtime, wrapped in external scripts, or invoked through unsupported tools) will get through.
- It inspects parsed shell commands for known destructive patterns (`git`, filesystem/disk, Prisma/SQL, Docker/Podman, Terraform/OpenTofu, `kubectl`); it cannot determine whether a custom script or compiled binary performs destructive actions.
- `sh` and `ps1` guard files are launchers requiring Node.js on `PATH` (or `PLAYBOOKS_NODE`); if Node.js or `pre-tool-safety.js` is missing, they fail closed.
- Only **Claude Code 2.1.358** was verified inside the real agent; Antigravity, Codex, Cursor (Grok Build desktop), and Gemini CLI configs were verified by running the configured command strings against vendor documentation *(verified against documentation only)*.
- Codex and Gemini CLI hooks cannot prompt interactively, so the guard emits `deny` instead of asking.

## Safe Remote Execution Practices

Consumers referencing scripts or workflows by remote URI should:

- Pin an immutable **release tag** (e.g., `v0.2.0`) or **commit SHA** rather than a mutable branch like `main` in production CI/CD pipelines.
- Download and inspect scripts before executing them; on PowerShell, download `sanitize-scan.ps1` to a file and run `powershell -File .\sanitize-scan.ps1` rather than executing it as a scriptblock.
- Run `use.sh` / `use.ps1` without `--force` / `-Force` by default so differing local files are never overwritten silently.
