# Incident Triage Playbook

A universal framework for diagnosing and resolving production or CI incidents.

## 1. Stabilize First
- Confirm blast radius (who/what is affected) and whether a recent deploy or config change correlates with start time.
- Prefer a fast, safe mitigation (rollback, feature-flag off, rate-limit) before deep root-cause refactoring.

## 2. Gather Evidence
- Capture exact timestamps (UTC), failing component, error messages, and correlation/request IDs.
- Avoid pasting raw secrets, tokens, or PII into tickets or public logs.

## 3. Isolate & Fix
- Reproduce the failure in a minimal test case where possible.
- Implement the smallest safe fix, verify with tests, and deploy cleanly.

## 4. Follow Up
- Document root cause, timeline, and preventive action items (tests, alerts, or guardrails).

> Source & updates: [HelperSetu/coding-playbooks](https://github.com/HelperSetu/coding-playbooks) · Star on GitHub if helpful.
