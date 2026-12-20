# Security Policy

## Reporting a Vulnerability or Sensitive Data Leak

If you discover a security issue, unsafe script behavior, or an accidental leak
of sensitive data in this public repository:

1. **Do not** open a public issue containing exploit details or exposed secrets.
2. Report it privately via GitHub Security Advisories on this repository
   (`Security` -> `Advisories` -> `Report a vulnerability`).

## Safe Remote Execution Practices

Consumers referencing scripts or workflows by remote URI should:

- Pin an immutable **release tag** (e.g., `v0.1.0`) or **commit SHA** rather than
  a mutable branch like `main` in production CI/CD pipelines.
- Download and inspect or verify checksums before executing remote shell scripts.
