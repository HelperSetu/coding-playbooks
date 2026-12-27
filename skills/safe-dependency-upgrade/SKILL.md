---
name: safe-dependency-upgrade
description: >-
  Audits, researches breaking changes, dry-runs, plans, and safely upgrades all
  dependencies across any polyglot project or monorepo without introducing
  breaking changes. Use this skill whenever the user asks to audit, check for
  updates, plan, or upgrade project dependencies (npm, pnpm, yarn, Python/uv/pip,
  Docker images, CI actions, or pre-commit hooks).
---

# Safe Dependency Upgrade Workflow

Follow all six phases in strict order. **Never modify manifests, lockfiles, or
installed environments during Phases 1–5**, and **never apply upgrades without
explicit user approval of the Phase 5 plan** (unless the user explicitly asks
to execute immediately).

## Phase 1: Full Dependency Inventory

1. **Discover all manifests, lockfiles, and infra pins** (skipping
   `node_modules`, `.venv`, `venv`, `dist`, `build`, `.git`, caches inside the
   repository root):
   - JavaScript / TypeScript: `package.json`, `package-lock.json`,
     `pnpm-lock.yaml`, `yarn.lock`, `bun.lock*`, `.nvmrc`, `.node-version`
   - Python: `pyproject.toml`, `uv.lock`, `poetry.lock`, `requirements*.txt`,
     `Pipfile*`, `.python-version`
   - Other ecosystems if present: `Cargo.toml`/`Cargo.lock`, `go.mod`/`go.sum`,
     `Gemfile*`, `pom.xml`, `build.gradle*`, `*.csproj`
   - Infra & CI pins: `Dockerfile*`, `docker-compose*.yml`/`compose*.yml`,
     `.github/workflows/*.yml`, `.pre-commit-config.yaml`, `mise.toml` /
     `nx.json` / `turbo.json` / `.moon/`
2. **Detect monorepo hygiene anomalies immediately**:
   - Duplicate/nested lockfiles inside workspace sub-packages (e.g., an extra
     `apps/web/package-lock.json` alongside a root workspace `package-lock.json`).
   - Drift between manifest ranges (`package.json` / `pyproject.toml`), lockfile
     versions, and currently installed versions (`node_modules` / `.venv`).
   - Empty or stale lockfiles (e.g., `uv.lock` with 0 packages).
   - Runtime version mismatches between local dev, CI, Dockerfiles, tool
     managers (`mise.toml`), and `engines` / `requires-python`.
   - Missing or ad-hoc monorepo orchestration (plain scripts vs. workspace
     managers / task runners).
3. **Run the bundled audit script** for npm and Python projects (requires
   **Python 3.11+** and the sibling `dep_collect.py` and `dep_registry.py`
   modules in `<skill-dir>/scripts/`):
   ```bash
   python "<skill-dir>/scripts/audit_dependencies.py" --root . --out ./dep-audit.json
   ```
   (On Windows without global `python`, use `.\.venv\Scripts\python.exe` or
   `uv run python`.) Skip-directory filtering applies only relative to `--root`,
   so checkouts under folders named `build` or `dist` still work. Non-registry
   npm specs containing `:` (`workspace:`, `file:`, `git+https:`, `npm:`, URLs)
   are skipped. Review the summary and delete the temporary JSON output when
   finished or store it in scratch space outside the repo.

## Phase 2: Query Official Registries for Upgrades

Always query **official sources only** — never rely on memory or third-party blogs:

- **npm**: `https://registry.npmjs.org/<pkg>` (`dist-tags.latest`, `versions`,
  `deprecated`, `engines`, `peerDependencies`, publish timestamp).
- **PyPI**: `https://pypi.org/pypi/<pkg>/json` (latest non-yanked,
  non-prerelease version — post-releases such as `1.0.post1` are treated as
  final releases — `requires_python`, `provides_extra`, `requires_dist`).
- **Other ecosystems**: `cargo outdated`, `go list -m -u all`, official GitHub
  Releases API, Docker Hub / official registry tags.
- **Verify every existing manifest version floor exists** on the registry (the
  bundled script checks this automatically, including partial floors such as
  `^1.2`). Environment markers (`; ...`) and upper-bound/excluding operators
  (`<`, `<=`, `!=`) are not treated as floors. Flag nonexistent pins (e.g.,
  `~6.0.4` when only `6.0.3` exists), yanked releases, or removed extras (e.g.,
  `pkg[old-extra]` where the upstream dropped the extra).
- **Check failed lookups explicitly**: The audit script exits `0` when it ran,
  and records any failed npm/PyPI registry lookup under `ANOMALIES` as
  `Lookup failed:` (`status: "error:..."` in JSON). Never treat a failed lookup
  as clean or up-to-date.
- **Classify every dependency**: `up-to-date`, `patch`, `minor`, `major`,
  `deprecated`, `unpinned`, or `missing/nonexistent`. Record both *vs. manifest*
  and *vs. lockfile/installed*.
- Also check runtime/infra pins (Node.js LTS, Python, base images, GitHub
  Actions, pre-commit hooks, package manager version).

## Phase 3: Research Breaking Changes from Official Sources

For **every major upgrade**, every **0.x minor upgrade**, and any **high-impact
minor upgrade** (frameworks, build tools, crypto/auth, billing, DB/ORM, job
queues, type checkers, test runners, sanitizers):

1. Fetch official changelogs, release notes, and migration guides (upstream
   GitHub `CHANGELOG.md` / Releases, official docs such as `angular.dev`,
   `vitest.dev`, `astro.build`, `cryptography.io`, `scikit-learn.org`, etc.).
2. Check **intermediate patch regressions** — e.g., if `x.0.0` had a regression
   fixed in `x.0.1`, pin the floor to `>=x.0.1`.
3. Note **peer dependency**, **`engines.node`**, and **`requires_python`**
   constraints — including transitive/optional extras that cap the runtime
   (e.g., `<3.15`).
4. **Grep the repository's actual source code** for removed/changed APIs,
   deprecated helpers, config flags, and DB migration requirements. Ground every
   risk assessment in real code usage rather than generic bullet lists.
5. Check **operational side effects**: database pre/post SQL migrations, volume
   layout changes (e.g., PostgreSQL major upgrades), API version pins (e.g.,
   Stripe), cache/artifact directory changes, and security defaults (e.g., TLS
   fail-closed).
6. **Ecosystem & Tooling Modernization Check** (always research from official
   sources and keep proposals strictly separate from in-place upgrades):
   - **Monorepo orchestration**: Note whether the repo uses a task runner /
     orchestrator (`moon`, `nx`, `turborepo`, `just`, `mise`, `uv workspaces`,
     `pnpm workspaces`) or ad-hoc scripts, and recommend whether adopting one
     is worth the complexity for the repo's size and language mix (e.g., `moon`
     + `proto` / `uv workspaces` for polyglot Python + TS, avoid JS-only runners
     for Python-heavy repos).
   - **Replacement candidates**: Identify aging, stagnant, superseded, or
     high-friction dependencies and tooling (e.g., slower linters/type checkers/
     formatters, unmaintained libraries, redundant runtime servers) and compare
     against actively maintained, community-adopted alternatives with migration
     cost, trade-offs, and clear recommendation (*replace now / explore later /
     keep*).

## Phase 4: Dry-Run Upgrade Resolution (Non-Destructive)

Test dependency resolution **without modifying the repository**:

- **npm workspaces**:
  1. Run `npm install --dry-run --no-audit --no-fund` and
     `npm ci --dry-run --no-audit --no-fund` against the current repo to surface
     pre-existing lockfile/CI failures (`ERESOLVE`).
  2. Copy all `package.json` files to an isolated temporary directory and run
     `npm install --package-lock-only --dry-run --no-audit --no-fund` for:
     - **Baseline**: current manifest specs (no stale lockfile).
     - **All-latest**: every dep bumped to `latest` (reveals peer conflicts).
     - **Max-compatible**: hold back conflicting majors, drop deprecated stubs.
- **Python (`uv` / `pip`)**:
  - Run `uv pip install --dry-run --upgrade --python <venv-python> <all workspace packages & extras>`
    (or `uv lock --dry-run --upgrade` for uv workspaces).
  - Capture **all warnings** (dropped/missing extras, resolver backtracks) and
    **transitive major bumps** (e.g., `python-dateutil`, `soupsieve`,
    `sse-starlette`).
- **Explicit drop / hold highlight rule**: Before dropping, replacing, or
  holding back ANY dependency (incompatible major, deprecated stub, dropped
  extra), explicitly list:
  - Package & current -> latest version
  - Exact blocking reason (verbatim `ERESOLVE` / peer / `requires_python` /
    deprecation message)
  - Impact if forced vs. held/dropped
  - Recommended action & condition to revisit later

## Phase 5: Phased Upgrade Plan (Present for Approval)

Write a structured, phased plan artifact and **stop for user approval** before
making any edits. Order phases from lowest risk to highest risk so each phase
can be committed, verified, and rolled back independently:

1. **Phase 0 — Hygiene & Pre-existing Blockers**: Fix nonexistent version pins,
   stale/duplicate lockfiles, empty lockfiles, removed extras, runtime/CI drift,
   and pre-existing `npm ci` / `ERESOLVE` failures.
2. **Phase 1 — Safe Patch & Compatible Minor Upgrades**: Grouped by ecosystem
   (e.g., frontend apps, Python packages, dev tooling).
3. **Phase 2 — Coordinated Ecosystem & Medium-Risk Minor Upgrades**: Frameworks
   and peer-coupled clusters (e.g., Angular core/CLI/build/SSR, Astro +
   integrations, Vitest + coverage + jsdom, FastAPI + Uvicorn + Pydantic,
   OpenTelemetry packages, Boto3 + stubs).
4. **Phase 3 — Breaking Minor / 0.x / Major Upgrades**: One isolated phase (or
   sub-step) per breaking upgrade, with exact code changes, DB/infra migration
   steps, and explicit rollback plan.
5. **Phase 4 — Infrastructure, Docker, CI & Pre-commit Pins**: Base images,
   Node/Python CI versions, GitHub Actions majors, pre-commit hook revs.
6. **Held Back / Dropped Table**: Clearly list everything intentionally held or
   dropped and why.
7. **Optional Tooling Modernization Table**: Present any recommended
   monorepo orchestrators or library/tool replacements discovered in Phase 3.6
   as **opt-in** choices (never bundle unapproved swaps into in-place upgrade
   phases).
8. **Verification Gate per Phase**: Exact build, lint, type-check, unit/E2E
   test, and lockfile-reproducibility commands (`npm ci --dry-run`, etc.) that
   MUST pass before advancing to the next phase.

## Phase 6: Safe Execution (Only After Approval)

When the user approves the plan:

1. Execute **one phase at a time**, keeping unrelated changes out of each step.
2. Update manifests using package manager commands when possible so lockfiles
   and integrity hashes stay valid; never hand-edit lockfiles.
3. Apply any required code/config/migration adaptations documented in Phase 3.
4. Run the **full verification gate** for every touched project (tests, type
   checks, lint, format, build, `npm ci --dry-run` / clean lock check).
5. If a verification step fails, read the exact stack trace/error and fix the
   root cause — **never bypass with `--force`, `--legacy-peer-deps`, skipped
   tests, or weakened type checks**. If an upgrade proves unresolvable cleanly,
   roll back that package, document the blocker, and report it to the user.
6. Finish with a summary of upgraded versions, held/dropped packages, code
   adaptations made, and verification results.

> Source & updates: [HelperSetu/coding-playbooks](https://github.com/HelperSetu/coding-playbooks) · Star on GitHub if helpful.
