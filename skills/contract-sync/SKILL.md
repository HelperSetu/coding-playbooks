---
name: contract-sync
description: >-
  Design, generate, and verify shared API and data-model contracts across
  polyglot stacks (OpenAPI/JSON Schema/TypeScript -> TypeScript, Python
  Pydantic, and Dart/Flutter models). Trigger when adding or changing DTOs,
  enums, event payloads, or cross-service client models.
license: Apache-2.0
---

# Cross-Stack Contract Synchronization

## When to Use

Use whenever API request/response DTOs, shared enums, webhook events, or domain
schemas are added or modified across backend services and frontend/mobile clients.

## 1. Single Source of Truth Pipeline

Keep one canonical schema definition and generate downstream language bindings
from it rather than hand-maintaining duplicate models:

```mermaid
flowchart LR
    Source["Canonical Contracts<br/>(OpenAPI / JSON Schema / TS Types)"]
    Gen["Codegen / Sync Script<br/>(e.g. gen:contracts)"]
    TS["TypeScript Clients & DTOs"]
    PY["Python Pydantic Models"]
    DART["Dart / Flutter Models"]

    Source --> Gen
    Gen --> TS
    Gen --> PY
    Gen --> DART
```

## 2. Synchronization Workflow

1. **Edit only the canonical source** (e.g., `packages/contracts/` or
   `schemas/openapi.yaml`).
2. **Run the repository contract generator** (e.g., `npm run gen:contracts` or
   `make sync-contracts`) immediately after any schema change.
3. **Verify golden fixtures & serialization parity**: Check round-trip JSON
   serialization, decimal/date formats, and enum values against shared golden
   test fixtures (`fixtures/*.json`).
4. **Re-run downstream type checks** across every consuming workspace:
   - TypeScript: `npx tsc --noEmit`
   - Python: `mypy --strict <src>` / `pytest`
   - Dart/Flutter: `flutter analyze` / `dart test`

## 3. Rules & Guardrails

- **Never hand-edit generated files**: Mark generated directories with a clear
  header comment (`// GENERATED CODE - DO NOT MODIFY BY HAND`) and verify in CI
  that regenerating produces zero git diff.
- **Backward Compatibility**: Prefer additive optional fields and expand-contract
  migrations over breaking field renames/removals when clients deploy
  independently.

> Source & updates: [HelperSetu/coding-playbooks](https://github.com/HelperSetu/coding-playbooks) · Star on GitHub if helpful.
