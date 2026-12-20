# Security & Hygiene Baseline

Apply these baseline controls across backend services, frontend apps, CLIs, and
automation scripts:

- **Secrets Management**: Read secrets exclusively from environment variables or a
  secrets manager at runtime; never hardcode defaults that resemble real tokens.
- **Least Privilege**: Request the narrowest OAuth/API scopes, filesystem paths,
  and database permissions needed for the task.
- **Input & Path Validation**: Canonicalize and constrain user-supplied file paths
  to an explicit base directory; parameterize all database queries and shell args.
- **Immutable Remote Pins**: In CI workflows and automated installers, pin third-party
  actions, containers, and remote scripts to explicit tags or commit SHAs.
- **Clean Logging**: Redact tokens, authorization headers, passwords, and PII
  before writing logs or telemetry.

> Source & updates: [HelperSetu/coding-playbooks](https://github.com/HelperSetu/coding-playbooks) · Star on GitHub if helpful.
