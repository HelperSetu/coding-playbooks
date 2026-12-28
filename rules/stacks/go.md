# Go Standards

Production rules for Go 1.26+ backend services, HTTP APIs, CLIs, and workers.

## 1. Layout, Naming & Modularity

- Place application-private packages under `internal/`; export only intentionally public contracts and keep `cmd/<service>/main.go` thin (config, wiring, startup, and shutdown).
- Follow Effective Go and Go Code Review Comments: short lowercase package names (avoid `util`/`common`), `MixedCaps` identifiers, consistent initialisms (`ID`, `HTTP`, `URL`), and concise doc comments on exported symbols.
- Keep source files focused and under ~300 lines; define small interfaces at the consumer boundary and return concrete structs.
- Prefer the standard library and small, permissively licensed dependencies (e.g., Apache-2.0, MIT, BSD) over heavy ORMs, reflection-based DI, or unnecessary frameworks.
- Use lowercase ordered unique identifiers (e.g., RFC 9562 UUIDv7) where sortable opaque IDs help indexing, and scope every query explicitly to the tenant/owner boundary in multi-tenant services.

## 2. Context, Errors, Config & Structured Logging

- Pass `context.Context` as the first parameter of every I/O, database, RPC, and request-boundary function; never store contexts in structs, and always call `cancel()` from derived contexts.
- Handle every error explicitly; wrap with `fmt.Errorf("<action>: %w", err)` for causal context and inspect with `errors.Is` / `errors.As`. Reserve `panic` for unrecoverable programmer bugs or startup assertions, never request handling.
- **Fail closed on config**: default the runtime environment mode to production (never development/local) so an unset variable cannot enable test doubles, skip auth, or relax checks. Validate required secrets and minimum lengths at startup and exit non-zero on error.
- Use `log/slog` with a JSON handler in production, contextual attributes, and `*Context` methods when a `context.Context` is in scope; never use `fmt.Println` in services or log secrets, OTPs, tokens, or PII (emails, phone numbers, credentials).

## 3. HTTP Servers, Persistence, Security & Messaging

- Always set explicit `net/http.Server` timeouts (`ReadHeaderTimeout`, `ReadTimeout`, `WriteTimeout`, `IdleTimeout`) and `MaxHeaderBytes`, close every HTTP response body, and shut down gracefully on `SIGINT`/`SIGTERM` with `signal.NotifyContext` and `server.Shutdown(ctx)`.
- Use parameterized SQL queries (`$1`, `?`) exclusively—never interpolate or concatenate untrusted input into SQL strings. Always close `sql.Rows`/`sql.Stmt`, check `rows.Err()`, bound database connection pools explicitly, and retry transient cold-start connections with backoff.
- Embed versioned SQL migrations in the binary and run them as a separate step before serving traffic under a database advisory lock, recording applied versions in a ledger table. Never edit a released migration; exercise down/rollback paths in CI.
- Store and compute monetary amounts as integer minor units (e.g., `int64` cents/paise) paired with an explicit ISO 4217 currency code—never `float32`/`float64`. Guard concurrent balance, quota, refund, and sequence updates with `SELECT ... FOR UPDATE` inside a transaction, and keep lifecycle state machines monotonic (late failures never overwrite successes; terminal states never revive).
- Verify webhook signatures on raw request bytes in constant time (`crypto/hmac` + `subtle.ConstantTimeCompare`) before decoding; treat unsigned or weakly authenticated callbacks as untrusted hints and re-fetch authoritative state from the upstream API before mutating records.
- Never store or emit plaintext secrets, API keys, or sensitive tokens (store hashes or authenticated ciphertext). Make message and webhook consumers idempotent (persisted idempotency key or unique constraint within a transaction) so duplicate or out-of-order deliveries are safe; do not wrap raw-body webhook routes with generic idempotency middleware.

## 4. Testing & Module Hygiene

- Prefer table-driven tests with `t.Run`, `t.Parallel()` where isolated, and `t.Context()`, `t.TempDir()`, and `t.Setenv()` for cleanup. Use fakes for external providers—never send real messages or trigger real side effects in tests.
- Keep `go.mod` and `go.sum` tidy (`go mod tidy -diff`), commit vendored dependencies only when required, and enforce formatting, `golangci-lint` (v2), `-race -shuffle=on`, coverage floors (higher on auth/security packages), `govulncheck`, secret scanning, and dependency license checks in CI.

## 5. Verification

```sh
gofmt -l .
go mod tidy -diff
CGO_ENABLED=0 go build -trimpath ./...
go vet ./...
golangci-lint config verify
golangci-lint run ./...
CGO_ENABLED=1 go test -race -shuffle=on -covermode=atomic -coverprofile=coverage.out ./...
go tool cover -func=coverage.out
govulncheck ./...
```

> Source & updates: [HelperSetu/coding-playbooks](https://github.com/HelperSetu/coding-playbooks) · Star on GitHub if helpful.
