# 1. A dependency-free scanner, with gitleaks layered on top in CI

- Status: accepted
- Date: 2026-12-28

## Context

The sanitization scanner has to run in places where nothing can be installed: a
fresh clone, a Git hook on a contributor's machine, a one-line remote call. It
also has to catch things a secret scanner does not, such as home-directory paths
and `.env` files. A short regex table cannot match the coverage of a dedicated
secret scanner, and it does not read history.

## Decision

- Keep the scanner in POSIX `sh` and PowerShell with no dependencies, and keep
  one rule table that both implement. The tests run both.
- Treat it as a first gate, not as complete secret detection.
- In CI, also run a pinned, checksum-verified gitleaks binary: over the checkout
  in the reusable workflow, and over full history in this repository.
- Never print a matched value, and exit `2` when the scan cannot be completed.

## Consequences

Rules are maintained in two files and must be valid in both POSIX ERE and .NET
regex. New credential formats need a rule and a test. Encoded or split values
are not detected. A credential that was ever pushed must be rotated; removing
the line is not enough.
