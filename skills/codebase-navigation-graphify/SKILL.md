---
name: codebase-navigation-graphify
description: >-
  Navigate a repository through a local code graph built with graphify, instead
  of grepping and reading whole files. Trigger when asked where something is
  defined, what uses it, how two parts connect, or what a change would affect,
  and before exploring an unfamiliar codebase.
license: Apache-2.0
---

# Codebase Navigation with graphify

[graphify](https://github.com/Graphify-Labs/graphify) (Apache-2.0) parses code
with tree-sitter into a graph you can query from the shell. It answers "where is
it, what uses it, what breaks" for far fewer tokens than reading files.

The commands below were checked against **0.9.100**.

## 1. Install (once per machine)

```sh
uv tool install "graphifyy==0.9.100"       # or: pipx install "graphifyy==0.9.100"
uv tool install "graphifyy[sql]==0.9.100"  # if the repository has .sql files
```

The PyPI package is `graphifyy` with a double y; the command is `graphify`.
Other `graphify*` packages on PyPI are not affiliated with the project.

## 2. Build the graph

```sh
export GRAPHIFY_BACKEND=none          # never call a model
graphify extract . --code-only        # first time in a checkout
graphify update .                     # after changing code
```

- Keep `--code-only`. Without it, `extract` sends documents and images to
  whichever model provider it finds an API key for in the environment.
- Output goes to `graphify-out/`. Add it to `.gitignore` and never commit it.
- `graphify update . --force` replaces the graph after a refactor that deleted
  a lot of code.

## 3. Ask it

```sh
graphify query "<symbol and file names>" --budget 1500
graphify explain "<Symbol>"            # one node and its neighbours
graphify affected "<Symbol>"           # impact, before changing it
graphify path "<A>" "<B>"              # add --undirected if nothing is found
graphify god-nodes --top 10            # the most connected symbols
```

- Query with symbol or file names; long sentences return noise.
- A truncated answer says so and suggests a larger `--budget`.
- Exit status: `0` answered, `3` ambiguous name (candidates are listed),
  `4` no such node.
- Then read only the line ranges the answer points to.

## 4. Limits

- The graph is a map, not proof: confirm in source before you rely on it.
- It can miss runtime wiring such as routes, event subscriptions, dependency
  injection, configuration and SQL built from strings. Grep for those.
- Edges marked `INFERRED` were guessed by name resolution; `EXTRACTED` ones are
  explicit in the source.
- `query`, `path` and `explain` calls are logged to
  `~/.cache/graphify-queries.log`. Set `GRAPHIFY_QUERY_LOG_DISABLE=1` to stop.
- `graphify hook install` edits `.gitattributes` and rebuilds in the
  background. Do not run it in a shared repository without agreement.

## 5. Make later sessions use it

Add a short pointer to the repository's `AGENTS.md`: the build command, the four
query commands and "confirm in source". Keep it brief, because every agent
reads it on every turn. Claude Code reads `AGENTS.md` only when there is no
`CLAUDE.md`, so if the repository has one, make it import the file with a line
containing `@AGENTS.md`.

> Source & updates: [HelperSetu/coding-playbooks](https://github.com/HelperSetu/coding-playbooks) · Star on GitHub if helpful.
