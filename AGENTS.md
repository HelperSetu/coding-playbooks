# coding-playbooks

A public library of agent skills, rules, hooks, scripts and templates. Nothing
here may mention private projects, people, local paths or secrets.

## Finding your way around (before reading files)

A local code graph answers "where is it, what uses it, what breaks" far more cheaply than grep and
whole-file reads.

    graphify extract . --code-only   # first time in a checkout; local parsing, no model calls
    graphify update .                # after changing code
    graphify query "<symbol and file names>" --budget 1500
    graphify explain "<Symbol>"
    graphify affected "<Symbol>"     # impact, before changing it
    graphify path "<A>" "<B>"

- Query with symbol or file names; long sentences return noise.
- Then read only the line ranges it points to.
- The graph is a map, not proof: confirm in source. It can miss runtime wiring (routes, events,
  config, SQL built in strings).
- Never commit `graphify-out/`. Install: `uv tool install "graphifyy[sql]==0.9.100"`.

## Tools and skills for this repo

    npm ci && npm run lint           # ESLint, zero warnings
    npm test                         # Node and Python tests
    npm run coverage                 # JavaScript coverage floor
    npm run catalog                  # catalog and docs must match the files
    sh tests/shell-coverage.sh       # Linux with kcov
    node tests/ps-coverage.mjs       # needs PowerShell
    sh scripts/sanitize-scan.sh .    # before every push

- `catalog.json` is the source of truth; `node scripts/catalog.mjs --write` regenerates the TSV.
- The `.sh` and `.ps1` variants of a script must behave the same; the tests run both.
- Every fixed bug gets a regression test that fails first.
- Shared skills, read only when the task needs one: [repo-hygiene](skills/repo-hygiene/SKILL.md),
  [public-sanitization](skills/public-sanitization/SKILL.md),
  [safe-dependency-upgrade](skills/safe-dependency-upgrade/SKILL.md),
  [code-reviewer](agents/code-reviewer.md).
