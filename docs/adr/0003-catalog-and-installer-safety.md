# 3. One catalog as the source of truth, and installers that do not overwrite

- Status: accepted
- Date: 2026-12-28

## Context

Consumers fetch files by URL. A second hand-maintained index drifted from the
first, some entries installed under names their tool does not read, and an
installer that writes as it downloads can overwrite a project's own
instructions or leave a truncated file behind.

## Decision

- `catalog.json` is edited by hand. `scripts/catalog.mjs` generates the TSV and
  the URLs, and CI checks files, links, versions and counts against it.
- Installers treat the catalog as untrusted input, download every file before
  writing any, and replace a differing file only when told to.
- Documentation pins a release tag; breaking changes ship under a new tag.

## Consequences

A release is not complete until its tag exists, because the documented URLs point
at it. Re-installing over local edits needs `--force` or `-Force`, and merging
agent settings is left to the person.
