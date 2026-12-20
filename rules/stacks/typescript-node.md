# TypeScript & Node.js Standards

Production rules for TypeScript services, libraries, and Node.js applications.

## 1. Strict Typing & Compiler Constraints

- Enable `"strict": true` (plus `noUncheckedIndexedAccess` where practical) in `tsconfig.json`.
- Prohibit `as any` casts; model untyped inputs as `unknown` and narrow with type guards or schema validators (e.g., Zod, `class-validator`).
- Declare explicit return types on exported functions, controller endpoints, and module boundaries.

## 2. Naming & Modularity

- **Classes, Interfaces, Types**: `PascalCase` (no `I` prefix on interfaces).
- **Enums**: `PascalCase` enum name with `UPPER_CASE` members (or `as const` union objects).
- **Variables & Functions**: `camelCase`; **Files**: `kebab-case` (e.g., `billing-service.ts`).
- **DTOs**: Suffix network/contract types with `Dto` (e.g., `CreateOrderDto`).
- Keep source modules focused and under ~300 lines; split growing services by responsibility.

## 3. Error Handling & Logging

- Never swallow errors in empty `catch` blocks; propagate or log structured context.
- Throw typed domain errors extending `Error` (or framework HTTP exceptions) rather than raw strings.
- Use a structured JSON logger instead of `console.log` in production code, and never log secrets, tokens, or sensitive PII.

## 4. Security & Runtime Safety

- Validate all external payloads, query params, and environment variables at startup/boundary.
- Avoid synchronous filesystem calls (`*Sync`) inside request handlers; use `node:fs/promises`.
- Clean up timers, streams, and event listeners on shutdown or teardown.

## 5. Verification

```sh
npx tsc --noEmit
npm run lint
npm test
```

> Source & updates: [HelperSetu/coding-playbooks](https://github.com/HelperSetu/coding-playbooks) · Star on GitHub if helpful.
