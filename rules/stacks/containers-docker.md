# Containers & Docker Standards

Production rules for Dockerfiles, multi-stage builds, and container runtime security.

## 1. Least Privilege & Image Hygiene

- Never run application processes as `root` in production containers; switch to an explicit non-privileged `USER` before `CMD`/`ENTRYPOINT`.
- Pin minimal official base images by major/minor version (and digest for high-assurance pipelines), avoiding `latest`.
- Bind container listeners to unprivileged ports (e.g., `3000`, `8000`, `8080`), never `<1024` as root.

## 2. Multi-Stage Builds & Layer Caching

- Separate build toolchains (compilers, dev headers, build-only dependencies) from the final runtime stage.
- Copy lockfiles and install dependencies before copying application source so layer caches stay effective.
- Maintain a `.dockerignore` excluding `.git`, `.env*`, `node_modules`, `.venv`, build caches, and tests.

## 3. Resilience & Signal Handling

- Handle `SIGTERM` and `SIGINT` for graceful shutdown (use an init process like `tini`/`dumb-init` or exec-form `ENTRYPOINT ["node", "..."]` rather than shell-form strings).
- Define explicit `HEALTHCHECK` probes (or orchestrator readiness endpoints) where appropriate.

## 4. Secrets & Twelve-Factor Config

- Never bake secrets, tokens, SSH keys, or `.env` files into image layers (`ENV`/`ARG`/`COPY`).
- Use runtime environment variables, mounted secret volumes, or BuildKit `--mount=type=secret` during builds.

## 5. Verification

```sh
docker build --pull -t app:verify .
hadolint Dockerfile
```

> Source & updates: [HelperSetu/coding-playbooks](https://github.com/HelperSetu/coding-playbooks) · Star on GitHub if helpful.
