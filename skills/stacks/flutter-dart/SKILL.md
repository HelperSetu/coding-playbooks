---
name: flutter-dart
description: >-
  Build and refactor Flutter apps and Dart packages with strict static analysis,
  StatelessWidget decomposition, async BuildContext safety, Drift/SQLite sync
  patterns, and 300-LOC modularity limits. Trigger when writing Flutter screens,
  Dart extensions, facades, or running flutter analyze and flutter test.
license: Apache-2.0
---

# Flutter & Dart Playbook

## When to Use

Use when developing or refactoring Flutter UI components, multi-step flows,
shared Dart packages, or local SQLite/Drift persistence layers.

## 1. Architecture & Boundaries

- **Stateless Presentation**: Keep screens and UI components as `StatelessWidget`
  accepting data and callbacks (`onChanged`, `onTap`) rather than embedding
  business logic or state-manager coupling directly in widget trees.
- **300-LOC File Limit**: Keep source files under ~300 lines (excluding
  generated `*.g.dart` / `*.freezed.dart`). Split multi-step flows into `steps/`
  files and shared primitives into dedicated widget files.

## 2. Core Patterns (Async Safety, Extensions & Facades)

- **Async Context Guard**: Always verify `if (!context.mounted) return;` after
  any `await` before touching `BuildContext`.
- **Extensions for Splitting**: Use `extension FeatureSync on Repository` in a
  separate file (`*_sync.dart`) to isolate secondary concerns without breaking
  public APIs.
- **Facade Barrel Files**: When splitting polymorphic implementations (e.g.,
  parsers), place each implementation in its own file and re-export from a clean
  facade (`export 'src/parsers/csv_parser.dart';`).

## 3. Persistence & Build/Test Hygiene

- For offline-first SQLite/Drift tables, include logical clock / `updatedAt`
  metadata and a dedicated `Tombstones` soft-delete pattern for sync reconciliation.
- Declare all directly imported dependencies in `pubspec.yaml`.
- In widget tests, avoid `tester.pumpAndSettle()` hanging on infinite animations
  by seeding deterministic initial states or using `tester.pump(duration)`.

## 4. Common Pitfalls

- Passing `BuildContext` across async gaps without checking `mounted`.
- Monolithic 800-line widget files mixing layout, validation, and I/O.
- Transitive imports missing from `pubspec.yaml`.

## 5. Verification Checklist

- [ ] `dart format --output=none --set-exit-if-changed .` passes.
- [ ] `flutter analyze` passes with zero warnings or errors.
- [ ] `flutter test` passes without animation timeouts or skipped assertions.

> Source & updates: [HelperSetu/coding-playbooks](https://github.com/HelperSetu/coding-playbooks) · Star on GitHub if helpful.
