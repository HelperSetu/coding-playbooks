# Release Checklist

A stack-agnostic guide for shipping a release safely (manual or agent-assisted).

## Pre-Release

- [ ] Default branch is green on CI (build, lint, typecheck, tests).
- [ ] Sanitization scan passes (`sanitize-scan.sh` / `sanitize-scan.ps1`).
- [ ] Third-party notices and `LICENSE` / `NOTICE` reflect any new dependencies or adapted files.
- [ ] Version bump and release notes / `CHANGELOG.md` are prepared.
- [ ] Breaking changes and migration steps are explicitly documented.

## Release

- [ ] Create an annotated semantic version tag (`git tag -a vX.Y.Z -m "Release vX.Y.Z"`).
- [ ] Push branch and tag (`git push origin main --tags`).
- [ ] Publish release notes and verify downloadable artifacts or container tags.

## Post-Release

- [ ] Smoke-test the published artifact / tagged URI in a clean environment.
- [ ] Monitor error rates and logs during the initial rollout window.

> Source & updates: [HelperSetu/coding-playbooks](https://github.com/HelperSetu/coding-playbooks) · Star on GitHub if helpful.
