#!/usr/bin/env python3
# Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0) — Star if useful.
"""Zero-dependency audit script for npm and Python dependency manifests.

Discovers package.json and pyproject.toml files, compares manifest floors and
lockfile versions against official npm and PyPI JSON APIs, verifies that
declared floor versions actually exist on the registry, and flags deprecated
packages, peerDependencies, engines, requires_python, and lockfile anomalies.

Exit status is 0 when the audit ran; a registry lookup that failed is listed
under ANOMALIES. Needs Python 3.11+ and the sibling dep_*.py modules.
"""

from __future__ import annotations

import argparse
import concurrent.futures
import json
from pathlib import Path

from dep_collect import collect_npm, collect_python
from dep_registry import bump_kind, check_npm, check_pypi, extract_floor, floor_exists


def lookup(names: list[str], check) -> dict[str, dict]:
    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as pool:
        return dict(zip(names, pool.map(check, names), strict=True))


def _assess(row: dict, info: dict, anomalies: list[str]) -> str | None:
    """Fields shared by both ecosystems. Returns the floor, or None on failure."""
    if not info["ok"]:
        row["status"] = f"error:{info['error']}"
        anomalies.append(f"Lookup failed: {row['manifest']} {row['name']}: {info['error']}")
        return None
    floor = extract_floor(row["spec"])
    row["latest"] = info["latest"]
    row["published"] = info["published"]
    row["floor_exists"] = floor_exists(floor, info["releases"]) if floor else True
    row["bump_vs_spec"] = bump_kind(floor, info["latest"]) if floor else "unpinned"
    return floor


def evaluate_npm(rows: list[dict], registry: dict, anomalies: list[str]) -> None:
    for row in rows:
        info = registry[row["name"]]
        if _assess(row, info, anomalies) is None:
            continue
        for key in ("deprecated", "engines", "peerDependencies"):
            row[key] = info[key]
        row["bump_vs_locked"] = bump_kind(row["locked"], info["latest"])
        # A partial range such as "^1.2" is current if the latest release is in it.
        floor = extract_floor(row["spec"])
        if floor and info["latest"].startswith(f"{floor}."):
            row["bump_vs_spec"] = "up-to-date"
        where = f"{row['manifest']} {row['name']}"
        if not row["floor_exists"]:
            anomalies.append(
                f"Nonexistent npm floor: {where}@{row['spec']} (latest={info['latest']})"
            )
        if row["deprecated"]:
            anomalies.append(f"Deprecated npm package: {where} — {row['deprecated']}")


def evaluate_python(rows: list[dict], registry: dict, anomalies: list[str]) -> None:
    for row in rows:
        info = registry[row["norm"]]
        floor = _assess(row, info, anomalies)
        if floor is None:
            continue
        row["requires_python"] = info["requires_python"]
        current = row["installed"] if row["installed"] != "NOT_INSTALLED" else floor
        row["bump_vs_installed"] = bump_kind(current, info["latest"])
        row["missing_extras"] = [e for e in row["extras"] if e not in info["provides_extra"]]
        if not row["floor_exists"]:
            anomalies.append(
                f"Nonexistent PyPI floor: {row['manifest']} {row['name']}{row['spec']} "
                f"(latest={info['latest']})"
            )
        if row["missing_extras"]:
            anomalies.append(
                f"Unknown/removed PyPI extra(s) on {row['name']}@{info['latest']}: "
                f"{row['missing_extras']} (available: {info['provides_extra']})"
            )


def print_report(anomalies: list[str], npm_rows: list[dict], py_rows: list[dict]) -> None:
    print("\n=== ANOMALIES ===")
    for anomaly in anomalies or ["None detected."]:
        print(f"  - {anomaly}")

    print("\n=== NPM UPGRADES ===")
    for row in npm_rows:
        current = row.get("bump_vs_spec") == "up-to-date" == row.get("bump_vs_locked")
        if not current or row.get("deprecated"):
            print(
                f"  {row['manifest']:30} | {row['name']:26} | spec={row['spec']:10} "
                f"| lock={row['locked']:10} -> {row.get('latest', 'ERR'):10} "
                f"(spec:{row.get('bump_vs_spec')} lock:{row.get('bump_vs_locked')})"
            )

    print("\n=== PYTHON UPGRADES ===")
    for row in py_rows:
        if not (row.get("bump_vs_spec") == "up-to-date" == row.get("bump_vs_installed")):
            print(
                f"  {row['manifest']:38} | {row['name']:36} | spec={row['spec']:11} "
                f"| inst={row['installed']:13} -> {row.get('latest', 'ERR'):10} "
                f"(spec:{row.get('bump_vs_spec')} inst:{row.get('bump_vs_installed')}) "
                f"py={row.get('requires_python')}"
            )


def main() -> None:
    parser = argparse.ArgumentParser(description="Audit npm and Python dependencies.")
    parser.add_argument("--root", type=Path, default=Path(), help="Repository root path")
    parser.add_argument("--out", type=Path, default=None, help="Optional JSON output path")
    args = parser.parse_args()
    root = args.root.resolve()

    anomalies: list[str] = []
    npm_rows = collect_npm(root, anomalies)
    py_rows = collect_python(root, anomalies)

    npm_names = sorted({row["name"] for row in npm_rows})
    py_names = sorted({row["norm"] for row in py_rows})
    print(f"Querying {len(npm_names)} npm packages and {len(py_names)} PyPI packages...")

    evaluate_npm(npm_rows, lookup(npm_names, check_npm), anomalies)
    evaluate_python(py_rows, lookup(py_names, check_pypi), anomalies)
    print_report(anomalies, npm_rows, py_rows)

    if args.out:
        payload = {"anomalies": anomalies, "npm": npm_rows, "python": py_rows}
        args.out.write_text(json.dumps(payload, indent=2), encoding="utf-8")
        print(f"\nWrote JSON report to {args.out}")


if __name__ == "__main__":
    main()
