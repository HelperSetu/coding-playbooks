# Universal Engineering Rules

These rules are tool-agnostic and stack-agnostic. Follow them across all projects
unless a more specific local project rule overrides them.

## Core Principles

1. **Correctness First**: Verify behavior with the project's actual tests, linters,
   and typecheckers after your final edit. Never claim a check passed without
   observing it pass.
2. **Minimal, Cohesive Changes**: Keep diffs focused on the requested task. Do not
   rewrite unrelated files or strip existing comments/docstrings unnecessarily.
3. **No Secret or Internal Leaks**: Never commit credentials, `.env` files, private
   keys, local user paths, or internal hostnames/IPs. Use `.env.example` with
   non-sensitive placeholders for required configuration.
4. **Fail Loudly & Safely**: Validate external inputs at boundaries, handle errors
   explicitly, avoid silent fallbacks that hide failures, and never expose stack
   traces or secrets in external error payloads.
5. **No Duplication**: Extract shared helpers rather than copying non-trivial logic,
   while keeping abstractions simple and local until reuse is proven.
6. **Respect Licenses**: Never copy unlicensed or proprietary code into a repository.
   Attribute adapted open-source code according to its license.

> Source & updates: [HelperSetu/coding-playbooks](https://github.com/HelperSetu/coding-playbooks) · Star on GitHub if helpful.
