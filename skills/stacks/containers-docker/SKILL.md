---
name: containers-docker
description: >-
  Author and harden multi-stage Dockerfiles and container configurations with
  non-root execution, minimal base images, clean .dockerignore, signal handling,
  and secret-free builds. Trigger when creating or auditing Dockerfiles,
  Compose files, or container CI pipelines.
license: Apache-2.0
---

# Containers & Docker Playbook

## When to Use

Use when authoring or reviewing Dockerfiles, container build stages, Compose
stacks, or container security hardening.

## 1. Architecture & Boundaries

- **Multi-Stage Segregation**: Always separate the `builder` stage (compilers,
  dev dependencies, build caches) from the `runner` stage (runtime binary/assets
  and production dependencies only).
- **Least Privilege**: Create or select an explicit non-root user (`USER appuser`
  or `USER node`) before `ENTRYPOINT` / `CMD`.

## 2. Core Patterns (Caching, Signals & Secrets)

- **Layer Cache Order**: Copy dependency manifests/lockfiles first, install
  dependencies, then copy source code.
- **Graceful Shutdown**: Use exec-form `ENTRYPOINT` / `CMD` (optionally wrapped
  with `tini` / `dumb-init`) so `SIGTERM` reaches the application process cleanly.
- **Twelve-Factor Secrets**: Never bake `.env` files, tokens, or private keys into
  `ARG`, `ENV`, or `COPY` layers; pass secrets at runtime or via `--mount=type=secret`.

## 3. Build & Runtime Assets

- Maintain a strict `.dockerignore` excluding `.git`, `.env*`, dependency caches,
  local artifacts, and test fixtures.
- Bind services to unprivileged ports (`>= 1024`, e.g., `8080`) and expose a
  healthcheck endpoint (`/healthz`).

## 4. Common Pitfalls

- Running containers as UID `0` (root) or using unpinned `:latest` base tags.
- Shell-form `CMD "node server.js"` swallowing `SIGTERM` during rolling deploys.
- Missing `.dockerignore` causing bloated build contexts or leaked `.env` files.

## 5. Verification Checklist

- [ ] `docker build --pull -t app:verify .` succeeds cleanly.
- [ ] `hadolint Dockerfile` (if available) reports no security/best-practice errors.
- [ ] `docker run --rm app:verify id` confirms non-root execution.
- [ ] Container starts, passes healthcheck, and exits cleanly on `SIGTERM`.

> Source & updates: [HelperSetu/coding-playbooks](https://github.com/HelperSetu/coding-playbooks) · Star on GitHub if helpful.
