---
name: repo-hygiene
description: >-
  Run a stack-agnostic repository hygiene and pull-request readiness review.
  Use when preparing a PR, reviewing a branch before merge, or standardizing
  commit history, documentation, configuration, and CI checks across projects.
---

# Repository Hygiene & PR Readiness

Apply this checklist to keep repositories maintainable regardless of language or
framework.

## Steps

1. **Inspect working tree and diff scope**
   - Check `git status` and `git diff --stat` to ensure no build artifacts, lockfile churn, debug logs, or scratch files are staged unintentionally.
   - Verify `.gitignore` covers OS files, editor folders, dependency caches, and `.env*` files (while keeping `.env.example` committed).

2. **Check change cohesion and commit quality**
   - Confirm changes stay focused on a single coherent task rather than mixing unrelated refactors.
   - Ensure commit messages explain *why* the change was made using clear imperative titles.

3. **Verify configuration and portability**
   - Confirm no hardcoded machine paths, local ports assumed without defaults, or undocumented environment variables were introduced.
   - When adding a new environment variable, document it in `.env.example` with a safe placeholder value.

4. **Verify tests, linters, and docs**
   - Run the project's existing build, typecheck, linter, and test suite after the final edit.
   - Update `README.md` or inline docstrings if public interfaces, CLI flags, or setup steps changed.

5. **Summarize verification factually**
   - Report the exact commands executed and their observed pass/fail scope before merging.

> Source & updates: [HelperSetu/coding-playbooks](https://github.com/HelperSetu/coding-playbooks) · Star on GitHub if helpful.
