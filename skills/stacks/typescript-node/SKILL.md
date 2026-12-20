---
name: typescript-node
description: >-
  Build and maintain strict TypeScript and Node.js backend services (including
  NestJS/Express/Fastify APIs and Prisma/PostgreSQL data layers). Trigger when
  creating endpoints, DTOs, auth guards, database schemas, migrations, or
  running TypeScript/Node test and lint suites.
license: Apache-2.0
---

# TypeScript & Node.js Backend Playbook

## When to Use

Use when building or refactoring Node.js HTTP APIs, modular services, DTO
contracts, authentication guards, or Prisma/SQL persistence layers.

## 1. Architecture & Boundaries

- **Controllers / Routes**: Parse and validate inputs via DTOs/schemas, apply
  auth guards, and delegate business logic to domain services.
- **Services**: Encapsulate domain invariants and orchestrate repositories or
  external clients without coupling to HTTP transport objects.
- **Modules**: Export explicit public service boundaries; keep files under ~300 LOC.

## 2. Core Patterns (Validation, Auth & Logging)

- **Strict Typing**: Run `"strict": true`; forbid `as any`. Narrow `unknown`
  inputs with `class-validator` DTOs or Zod schemas and explicit return types:
  ```typescript
  async createItem(dto: CreateItemDto): Promise<ItemResponseDto> {
    return this.itemService.create(dto);
  }
  ```
- **Auth & Guards**: Protect routes with explicit auth guards (e.g.,
  `@UseGuards(JwtAuthGuard)`) and extract identity via dedicated decorators.
- **Logging & Errors**: Inject a structured logger (`Logger`); never use raw
  `console.log` or swallow errors in empty `catch` blocks. Throw typed errors or
  HTTP exceptions (`NotFoundException`, `BadRequestException`).

## 3. Persistence & Migrations (Prisma / SQL)

- Include audit timestamps (`createdAt`, `updatedAt`) on domain tables and use
  fixed-precision decimals (`@db.Decimal(18, 4)`) for monetary amounts.
- Regenerate client types immediately after schema edits (`npx prisma generate`).
- Use `prisma migrate dev` / `prisma migrate deploy` for tracked environments;
  reserve `db push` strictly for disposable local prototyping.

## 4. Common Pitfalls

- Synchronous `fs.*Sync` calls inside request handlers blocking the event loop.
- Logging authorization headers, tokens, or PII in structured error payloads.
- Floating-point arithmetic on financial or billing quantities.

## 5. Verification Checklist

- [ ] `npx tsc --noEmit` passes with zero errors.
- [ ] Linter and formatter pass (`npm run lint`).
- [ ] Unit and integration tests pass (`npm test`).
- [ ] Pending DB migrations apply cleanly on a fresh database.

> Source & updates: [HelperSetu/coding-playbooks](https://github.com/HelperSetu/coding-playbooks) · Star on GitHub if helpful.
