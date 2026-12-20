# Flutter & Dart Standards

Production rules for Flutter apps, shared Dart packages, and offline-capable clients.

## 1. Strict Analysis & Type Safety

- Maintain zero warning- or error-level diagnostics under strict `analysis_options.yaml` (`flutter analyze`).
- Declare all directly imported packages in `pubspec.yaml` (`depend_on_referenced_packages`).
- Never use `BuildContext` across `await` gaps without checking `if (!context.mounted) return;` first.

## 2. Naming, Modularity & Widget Hygiene

- Prefer `StatelessWidget` for pure/presentational views, passing data via constructor arguments and actions via callbacks.
- Keep Dart source files under ~300 lines (excluding generated `*.g.dart` / `*.freezed.dart` files).
- Follow Single Responsibility: split multi-step wizards into `steps/` widgets, split wide DAOs/services with Dart `extension` files, and expose clean barrel `export` facades when splitting polymorphic implementations.

## 3. Error Handling, Persistence & Testing

- Handle async failures explicitly with typed result/error states rather than swallowing exceptions.
- For offline-first SQLite/Drift schemas, track sync timestamps/logical clocks and soft-delete tombstones cleanly.
- Avoid infinite animations blocking `tester.pumpAndSettle()` in widget tests; seed deterministic initial states or use `pump(duration)`.

## 4. Security & Secrets

- Never embed API secrets or signing keys in Dart source or `assets/`; pass public config via `--dart-define` and keep privileged operations on backend services.
- Never log sensitive tokens or PII in `debugPrint` / crash telemetry.

## 5. Verification

```sh
dart format --output=none --set-exit-if-changed .
flutter analyze
flutter test
```

> Source & updates: [HelperSetu/coding-playbooks](https://github.com/HelperSetu/coding-playbooks) · Star on GitHub if helpful.
