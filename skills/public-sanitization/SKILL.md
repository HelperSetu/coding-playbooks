---
name: public-sanitization
description: >-
  Audit a repository, branch, or diff before making it public or sharing it
  externally. Use when preparing open-source releases, extracting shared
  templates, or checking for leaked secrets, local filesystem paths, personal
  emails, internal hostnames, and unlicensed third-party code.
---

# Public Sanitization Audit

Use this workflow before publishing any repository, template, or code snippet to
a public remote.

## Steps

1. **Run the automated hygiene scanner**
   - From a POSIX shell:
     - Working tree (tracked + untracked non-ignored files):
       `sh ./scripts/sanitize-scan.sh .`
     - Staged commit content only:
       `sh ./scripts/sanitize-scan.sh --staged .`
   - From Windows PowerShell:
     - Working tree:
       `pwsh ./scripts/sanitize-scan.ps1` (or `powershell -File ./scripts/sanitize-scan.ps1`)
     - Staged commit content only:
       `powershell -File ./scripts/sanitize-scan.ps1 -Staged`
     - If running remotely, **download to a file first** (`irm <url> -OutFile sanitize-scan.ps1; powershell -File .\sanitize-scan.ps1`); invoking it as a scriptblock would exit your shell.
   - **Scanner behavior**:
     - Exit codes: `0` clean, `1` findings, `2` scan could not complete (fail closed).
     - Matched secret values are never printed, so CI logs do not become a second leak.
     - NUL bytes are stripped before matching so UTF-16 and mixed-encoding text are scanned.
     - No built-in self-exclusions; every non-ignored file is scanned.
   - **Customization**:
     - Add repository-specific forbidden regexes to `.sanitize-patterns` (one per line) or `SANITIZE_EXTRA_PATTERNS` (comma- or newline-separated, preserving `{m,n}` quantifiers). Patterns must be valid in **both POSIX ERE and .NET regex**.
     - Skip non-sensitive paths with globs in `.sanitizeignore`.
     - Suppress a known non-secret line with the inline marker `sanitize:allow` (use sparingly).

2. **Verify git history, not just `HEAD`**
   - A clean working tree is not enough if secrets or internal files existed in earlier commits.
   - Check commit authors and emails:
     `git log --format="%an <%ae>" | sort -u`
   - Check for deleted sensitive files in history:
     `git log --all --full-history -- "*.env*" "*secret*" "*credential*" "*.pem" "*.key"`

3. **Audit paths, identifiers, and environment variables**
   - Replace machine-local paths (`/Users/...`, `/home/...`, `C:\Users\...`) with generic placeholders like `<workspace>` or `$PROJECT_ROOT`.
   - Replace internal hostnames, private IP ranges (`10.x`, `172.16-31.x`, `192.168.x`), and internal URLs with RFC-reserved examples (`example.com`, `192.0.2.1`).
   - Replace internal service/project codenames with generic domain terms.

4. **Audit licensing and third-party attributions**
   - Confirm a clear root `LICENSE` file is present.
   - Confirm any adapted open-source files retain their original copyright/license headers and appear in `THIRD_PARTY_NOTICES.md` (and `NOTICE` when required).
   - Confirm no unlicensed or proprietary code was copied or lightly paraphrased.

5. **Confirm clean verification**
   - Re-run the scanner after all edits and confirm exit code `0` with zero findings.
   - Remember: regex scanners do not replace dedicated tools like `gitleaks`, history purging, or rotating any exposed credential.

> Source & updates: [HelperSetu/coding-playbooks](https://github.com/HelperSetu/coding-playbooks) · Star on GitHub if helpful.
