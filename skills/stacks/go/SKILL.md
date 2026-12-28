---
name: go
description: >-
  Build and maintain Go 1.26+ backend services, HTTP APIs, workers, and CLIs
  following Effective Go, Go Code Review Comments, golangci-lint v2, slog,
  fail-closed config, embedded migrations, parameterized SQL, webhook safety,
  idempotent consumers, and race-tested CI gates. Trigger when creating
  handlers, internal packages, database queries, migrations, consumers, or
  running Go lint, test, and security verification suites.
license: Apache-2.0
---

# Go Backend Playbook

## When to Use

Use when building, reviewing, or refactoring Go 1.26+ HTTP services, internal
packages, SQL persistence layers, schema migrations, webhooks, background
workers, or CI checks.

## 1. Architecture & Package Boundaries

- **Entrypoints (`cmd/<service>`)**: Parse and validate config, wire
  dependencies, install signal handling, and run servers/workers or a separate
  `migrate` subcommand; keep business logic out of `main`.
- **Private Domain Code (`internal/`)**: Place handlers, services, stores, and
  adapters under `internal/` so packages cannot be imported externally.
- **Interfaces & Dependencies**: Define minimal interfaces where consumed,
  return concrete types, and follow Effective Go / Go Code Review Comments
  naming (short lowercase packages, `MixedCaps`, `ID`/`HTTP`/`URL` initialisms).
  Favor the standard library and small, permissively licensed dependencies
  (Apache-2.0, MIT, BSD) over heavy ORMs or reflection DI.
- **Tenant & Route Boundaries**: Keep user-facing API routes, internal/admin
  routes, and raw-body webhook routes under separate auth middleware groups.
  Scope every multi-tenant query explicitly by tenant/owner ID and use
  lowercase ordered unique IDs (e.g., RFC 9562 UUIDv7) where helpful.

## 2. Core Patterns (HTTP Timeouts, Shutdown, Config, Errors & Logging)

- **Server Timeouts & Graceful Shutdown**: Always configure `net/http.Server`
  timeouts and drain in-flight requests on `SIGINT`/`SIGTERM`:
  ```go
  srv := &http.Server{
  	Addr:              addr,
  	Handler:           handler,
  	ReadHeaderTimeout: 5 * time.Second,
  	ReadTimeout:       15 * time.Second,
  	WriteTimeout:      30 * time.Second,
  	IdleTimeout:       60 * time.Second,
  	MaxHeaderBytes:    1 << 20,
  }

  ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
  defer stop()

  errCh := make(chan error, 1)
  go func() {
  	if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
  		errCh <- err
  	}
  	close(errCh)
  }()

  select {
  case err := <-errCh:
  	return fmt.Errorf("listen and serve: %w", err)
  case <-ctx.Done():
  	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
  	defer cancel()
  	if err := srv.Shutdown(shutdownCtx); err != nil {
  		return fmt.Errorf("shutdown server: %w", err)
  	}
  }
  ```
- **Fail-Closed Startup Config**: Default the environment mode to production so
  a forgotten setting never activates mock adapters, weakens validation, or
  skips auth. Refuse to start (exit non-zero with a clear config error) when
  required DSNs, keys, or minimum secret lengths are missing—and verify that
  behavior with a container smoke test in CI.
- **Context & Errors**: Pass `context.Context` first through every I/O call;
  never embed it in structs. Wrap errors with `%w` and inspect via `errors.Is`
  or `errors.As`.
- **Structured Logging**: Emit JSON logs with `log/slog` and explicit fields,
  preferring `*Context` methods when a `context.Context` is in scope. Redact
  secrets, authorization headers, OTPs, tokens, email addresses, phone numbers,
  and other sensitive PII in logs, errors, and dead-letter payloads.

## 3. Data, Migrations, Money & Row Locking

- **Parameterized SQL & Pool Bounds**: Always use placeholders (`$1`, `?`)
  rather than string formatting; close `sql.Rows`/`sql.Stmt` and check
  `rows.Err()`. Set explicit connection pool limits (min/max conns, idle and
  lifetime bounds) and bounded startup retry for database cold starts.
- **Embedded Ledgered Migrations**: Embed versioned `migrations/*.sql` files in
  the binary and expose a `migrate` command that applies pending migrations in
  order under a database advisory lock, recording each in a ledger table. Run
  `migrate` as a separate step before serving traffic. Never edit a released
  migration; keep down/rollback sections tested in CI, never auto-run them at
  startup.
- **Monetary Values**: Store amounts as integer minor units (`int64` cents,
  paise, etc.) with an explicit ISO 4217 currency code—never floating point.
- **Concurrency & Monotonic State**: Protect balance/credit debits, quota caps,
  partial refunds, last-owner invariants, and gap-free sequences with
  `SELECT ... FOR UPDATE` inside transactions. Model lifecycle states
  monotonically so late failures never overwrite successes and terminal states
  never revive.

## 4. Webhooks, Secrets & Idempotent Consumers

- **Raw-Body Signature Verification**: Read raw request bytes before decoding
  and verify webhook signatures in constant time (`crypto/hmac` +
  `subtle.ConstantTimeCompare`). Keep raw-body webhook routes outside generic
  request-idempotency middleware.
- **Authoritative State Over Untrusted Callbacks**: When an upstream callback
  is unsigned or uses weak authentication (e.g., static shared credentials),
  treat it solely as a trigger to call the upstream status API before mutating
  database state. Reconcile stalled open records with periodic jobs.
- **Idempotent Consumers & Event Timing**: Record processed message/event IDs
  via a unique constraint in the same transaction as side effects so retries
  and out-of-order deliveries are safe. Emit downstream events only after the
  durable state or artifact write succeeds, and carry identifiers/metadata
  rather than plaintext secrets.
- **Secret Storage & Comparison**: Hash one-time codes, API keys, and invite
  tokens or encrypt recoverable secrets with AEAD (e.g., AES-256-GCM); compare
  tokens and hashes in constant time. Never let callers select privileged
  policy/security classes directly.

## 5. Testing & Common Pitfalls

- Write table-driven tests with `t.Run`, `t.Context()`, `t.TempDir()`, and
  `t.Setenv()`; use fakes instead of real external providers.
- Run with `CGO_ENABLED=1 go test -race -shuffle=on` and enforce coverage
  floors in CI (e.g., 80% total, higher on auth/security packages). Pass `-p 1`
  when integration test packages share a single database or broker instance.
- Document intentional availability trade-offs explicitly (e.g., a rate limiter
  degrading to bounded per-replica in-memory state vs. failing closed during a
  database outage).
- **Common pitfalls**:
  - Defaulting the runtime environment mode to development/local in production.
  - Leaving `net/http.Server` timeouts unset (slowloris / hung connections).
  - Forgetting `defer resp.Body.Close()`, `defer cancel()`, or `rows.Err()`.
  - Storing `context.Context` inside structs or calling `panic` on bad input.
  - Using `float64` for money, decoding webhooks before verifying signatures,
    or building non-idempotent message handlers.

## 6. Verification Checklist

- [ ] `gofmt -l .` produces no output and `go mod tidy -diff` is clean.
- [ ] `CGO_ENABLED=0 go build -trimpath ./...` and `go vet ./...` pass cleanly.
- [ ] `golangci-lint config verify` and `golangci-lint run ./...` (v2) pass.
- [ ] `CGO_ENABLED=1 go test -race -shuffle=on -covermode=atomic -coverprofile=coverage.out ./...`
  passes and meets the coverage floor.
- [ ] `govulncheck ./...` reports no reachable vulnerabilities; secret and
  dependency license scans pass.
- [ ] Database migrations apply cleanly (`up` -> `down` -> `up`) in CI, and the
  binary exits non-zero when required config is absent.

> Source & updates: [HelperSetu/coding-playbooks](https://github.com/HelperSetu/coding-playbooks) · Star on GitHub if helpful.
