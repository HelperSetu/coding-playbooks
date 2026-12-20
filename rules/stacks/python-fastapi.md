# Python & FastAPI Standards

Production rules for Python 3.12+ services, packages, and FastAPI backends.

## 1. Strict Typing & Modern Syntax

- Use modern built-in generics (`list[str]`, `dict[str, Any]`, `X | None`) and PEP 695 `type` aliases instead of legacy `typing.List` / `Optional`.
- Annotate all function parameters and return types (`mypy --strict` / `ty check` clean); avoid untyped `*args` / `**kwargs` on public boundaries.
- Enforce `extra="forbid"` on strict request/response Pydantic v2 models where unexpected fields should fail loudly.

## 2. Naming & Modularity

- **Modules & Packages**: `snake_case.py`; **Classes**: `PascalCase`; **Functions & Variables**: `snake_case`; **Constants**: `UPPER_SNAKE_CASE`.
- Keep routers thin: isolate HTTP transport, domain services, and persistence repositories in separate modules under ~300 lines.

## 3. Error Handling, Async & Logging

- Never perform blocking file I/O, `time.sleep`, or synchronous HTTP calls inside `async def` routes; use `httpx.AsyncClient`, async drivers, or `asyncio.to_thread`.
- Raise structured `HTTPException` or custom domain exceptions mapped to explicit status codes; never silence exceptions with bare `except: pass`.
- Use structured logging (`logging` / `structlog`) with secret/PII redaction.

## 4. Security & Secrets

- Load settings via `pydantic-settings` or environment variables; never commit `.env` files or hardcoded credentials.
- Parameterize all SQL queries and validate file paths against an explicit base directory.

## 5. Verification

```sh
ruff format --check .
ruff check .
mypy --strict src/
pytest -v
```

> Source & updates: [HelperSetu/coding-playbooks](https://github.com/HelperSetu/coding-playbooks) · Star on GitHub if helpful.
