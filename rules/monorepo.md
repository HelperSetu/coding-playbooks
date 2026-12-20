# Monorepo Architecture, Boundaries & Verification Rules

Universal standards for polyglot monorepos spanning JavaScript/TypeScript, Python,
and Dart/Flutter workspaces.

## 1. Workspace Topology & Dependency Boundaries

- **Apps (`apps/<app>`)**: Keep deployment shells lightweight (entrypoints,
  routing, middleware, DI wiring). Core domain logic belongs in shared packages
  (`packages/` or `libs/`).
- **Acyclic Dependency Graph**: Shared libraries must never import from consumer
  applications. Enforce module-boundary lint rules to block circular imports.
- **Cross-App Isolation**: Independent frontend/backend apps must not
  cross-import internals directly; share code only through explicit versioned
  or workspace packages.

## 2. Lockfile & Dependency Integrity

- **Single Lockfile per Ecosystem**: Avoid nested duplicate lockfiles inside
  workspace sub-packages (keep one root `pnpm-lock.yaml` / `package-lock.json`,
  `uv.lock`, or coordinated `pubspec.lock`).
- **No Manual Lockfile Edits**: Update dependencies via package-manager commands
  (`pnpm add`, `npm install`, `uv lock`, `flutter pub get`).
- **No Ghost Dependencies**: Every imported third-party package must be declared
  in that workspace package's own manifest (`package.json`, `pyproject.toml`,
  `pubspec.yaml`).
- **Coordinated Shared Pins**: Keep shared runtime, ORM, and schema-generator
  versions aligned across all workspace members.

## 3. Orchestration, Caching & Compiler Isolation

- **Task Runners**: Prefer workspace task orchestrators (`moon`, `nx`, `turbo`,
  or native workspaces) with explicit `inputs` and `outputs` so builds and
  tests cache deterministically.
- **Cache Invalidation**: Register root config and environment schemas (`.env*`,
  formatter/linter configs) as global cache inputs.
- **Local Config Overrides**: Keep bundler or test-runner compiler workarounds
  scoped to local `tsconfig.spec.json` / `tsconfig.app.json` files rather than
  polluting root base configs.

## 4. Verification Before Completion

- Never declare a change complete without running the relevant lint, typecheck,
  build, and test targets for affected workspaces.
- When a check fails, inspect the exact error and fix the root cause—never
  weaken type checks, skip failing tests, or bypass hooks to force a pass.

> Source & updates: [HelperSetu/coding-playbooks](https://github.com/HelperSetu/coding-playbooks) · Star on GitHub if helpful.
