---
name: monorepo-hygiene
description: >-
  Orchestrate multi-workspace verification, affected checks, boundary audits,
  and failure triage across polyglot monorepos (TypeScript/Node, Astro, Python,
  and Flutter/Dart). Trigger when running affected builds/tests, diagnosing
  workspace drift, auditing boundaries, or preparing monorepo PRs.
license: Apache-2.0
---

# Monorepo Hygiene & Verification Orchestrator

## When to Use

Use when validating changes across multi-package repositories, setting up task
orchestration (`moon`, `nx`, `turbo`, `pnpm`, `uv`, `melos`), or auditing
workspace isolation and lockfile health.

## 1. Targeted Verification Matrix

Run checks scoped to the workspaces touched by your diff (plus affected
dependents):

| Ecosystem / Target | Typical Verification Commands | Pass Criteria |
| :--- | :--- | :--- |
| **JS / TS Apps & Libs** | `pnpm --filter <pkg> lint`<br>`pnpm --filter <pkg> typecheck`<br>`pnpm --filter <pkg> test`<br>`pnpm --filter <pkg> build` | Zero lint/type errors, all tests pass, clean production bundle. |
| **Astro Frontends** | `npx astro check`<br>`npm test`<br>`npm run build` | Zero template/Zod schema errors and clean static/SSR output. |
| **Python Packages & APIs** | `uv run ruff format --check .`<br>`uv run ruff check .`<br>`uv run mypy --strict <src>`<br>`uv run pytest -v` | Zero format/lint diffs, strict typing clean, all async/unit tests pass. |
| **Flutter / Dart Packages** | `dart format --output=none --set-exit-if-changed .`<br>`flutter analyze`<br>`flutter test` | Zero analyzer warnings and zero test timeouts/failures. |
| **Affected Orchestration** | `npx nx affected -t lint build test` or `pnpm exec moon ci` | All affected dependency graph targets pass with valid cache inputs. |

## 2. Boundary & Lockfile Audit

1. Verify no circular dependencies or app-to-app direct imports exist (`nx graph`,
   `moon query projects`, or ESLint boundary rules).
2. Confirm no nested duplicate lockfiles (`apps/*/package-lock.json`) crept in
   alongside a root workspace lockfile.
3. Confirm generated artifacts and contract outputs are up-to-date.

## 3. Common Failure Triage

- **Formatting failure**: Run the ecosystem formatter (`ruff format .`,
  `prettier --write .`, `oxfmt`, or `dart format .`).
- **Strict type mismatch (`mypy` / `tsc` / `flutter analyze`)**: Narrow `None` /
  `undefined` / `unknown` branches explicitly instead of casting.
- **Content/schema drift**: Compare frontmatter or payload fixtures against the
  canonical schema definition (`content.config.ts`, OpenAPI, or Pydantic models).

## 4. Verification Checklist

- [ ] Affected workspaces built, linted, typechecked, and tested cleanly.
- [ ] Workspace boundaries remain acyclic with no ghost dependencies.
- [ ] Lockfiles were updated only via package-manager tooling.

> Source & updates: [HelperSetu/coding-playbooks](https://github.com/HelperSetu/coding-playbooks) · Star on GitHub if helpful.
