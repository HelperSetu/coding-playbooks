#!/usr/bin/env python3
# Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0) — Star if useful.
"""Zero-dependency audit script for npm and Python dependency manifests.

Discovers package.json and pyproject.toml files, compares manifest floors and
lockfile versions against official npm and PyPI JSON APIs, verifies that
declared floor versions actually exist on the registry, and flags deprecated
packages, peerDependencies, engines, requires_python, and lockfile anomalies.
"""

from __future__ import annotations

import argparse
import concurrent.futures
import importlib.metadata
import json
import re
import tomllib
import urllib.parse
import urllib.request
from pathlib import Path

SKIP_DIRS = {
    "node_modules",
    ".venv",
    "venv",
    "dist",
    "build",
    ".git",
    ".astro",
    ".angular",
    "__pycache__",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
}


def norm_py(name: str) -> str:
    return re.sub(r"[-_.]+", "-", name).lower()


def parse_ver_tuple(v: str) -> tuple[int, ...]:
    m = re.match(r"^(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:\.(\d+))?", v.strip().lstrip("v"))
    if not m:
        return (0,)
    return tuple(int(x) for x in m.groups() if x is not None)


def is_py_prerelease(v: str) -> bool:
    return bool(re.search(r"(a\d|b\d|rc\d|dev\d|\.post|alpha|beta|pre)", v, re.I))


def bump_kind(cur: str, latest: str) -> str:
    if not cur or cur in ("MISSING", "NOT_INSTALLED", "UNKNOWN", "unpinned"):
        return "new/unknown"
    c = parse_ver_tuple(cur)
    l = parse_ver_tuple(latest)
    if cur.lstrip("^~>=v ") == latest.lstrip("v"):
        return "up-to-date"
    if l[0] > c[0]:
        return "major"
    if l[0] == c[0]:
        c1 = c[1] if len(c) > 1 else 0
        l1 = l[1] if len(l) > 1 else 0
        if l1 > c1:
            return "minor"
        if l1 == c1:
            c2 = c[2] if len(c) > 2 else 0
            l2 = l[2] if len(l) > 2 else 0
            if l2 > c2 or l > c:
                return "patch"
            if l == c:
                return "up-to-date"
    return "other"


def fetch_json(url: str) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": "safe-dependency-upgrade/1.0"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


def find_files(root: Path, filename: str) -> list[Path]:
    found: list[Path] = []
    for p in root.rglob(filename):
        if any(part in SKIP_DIRS for part in p.parts):
            continue
        found.append(p)
    return sorted(found)


def check_npm(pkg: str) -> dict:
    url = f"https://registry.npmjs.org/{urllib.parse.quote(pkg, safe='@/')}"
    try:
        data = fetch_json(url)
        dist_tags = data.get("dist-tags", {})
        latest = dist_tags.get("latest", "")
        versions = data.get("versions", {})
        meta = versions.get(latest, {})
        times = data.get("time", {})
        return {
            "ok": True,
            "latest": latest,
            "published": times.get(latest, "")[:10],
            "deprecated": meta.get("deprecated"),
            "engines": meta.get("engines"),
            "peerDependencies": meta.get("peerDependencies"),
            "all_versions": set(versions.keys()),
        }
    except Exception as exc:
        return {"ok": False, "error": str(exc), "all_versions": set()}


def check_pypi(pkg: str) -> dict:
    url = f"https://pypi.org/pypi/{urllib.parse.quote(pkg)}/json"
    try:
        data = fetch_json(url)
        info = data.get("info", {})
        releases = data.get("releases", {})
        stable = [
            v
            for v, files in releases.items()
            if files and not all(f.get("yanked") for f in files) and not is_py_prerelease(v)
        ]
        latest = info.get("version", "")
        if stable:
            stable.sort(key=parse_ver_tuple)
            latest = stable[-1]
        files = releases.get(latest, [])
        pub = files[0].get("upload_time_iso_8601", "")[:10] if files else ""
        return {
            "ok": True,
            "latest": latest,
            "published": pub,
            "requires_python": info.get("requires_python"),
            "provides_extra": info.get("provides_extra") or [],
            "all_releases": set(releases.keys()),
        }
    except Exception as exc:
        return {"ok": False, "error": str(exc), "all_releases": set()}


def parse_py_req(req: str) -> tuple[str, list[str], str]:
    m = re.match(r"^([A-Za-z0-9_.\-]+)(?:\[([^\]]+)\])?(.*)$", req.strip())
    if not m:
        return req.strip(), [], ""
    extras = [e.strip() for e in (m.group(2) or "").split(",") if e.strip()]
    return m.group(1), extras, m.group(3).strip()


def extract_floor(spec: str) -> str:
    m = re.search(r"(\d+(?:\.\d+)*)", spec)
    return m.group(1) if m else ""


def main() -> None:
    parser = argparse.ArgumentParser(description="Audit npm and Python dependencies.")
    parser.add_argument("--root", type=Path, default=Path(), help="Repository root path")
    parser.add_argument("--out", type=Path, default=None, help="Optional JSON output path")
    args = parser.parse_args()
    root = args.root.resolve()

    # Discover manifests and lockfiles
    pkg_jsons = find_files(root, "package.json")
    pkg_locks = find_files(root, "package-lock.json")
    pyprojects = find_files(root, "pyproject.toml")
    uv_locks = find_files(root, "uv.lock")

    anomalies: list[str] = []
    if len(pkg_locks) > 1:
        anomalies.append(
            "Multiple package-lock.json files found: "
            + ", ".join(str(p.relative_to(root)) for p in pkg_locks)
        )

    # Load root package-lock.json if present
    pl_pkgs: dict = {}
    if (root / "package-lock.json").exists():
        pl_pkgs = json.loads((root / "package-lock.json").read_text(encoding="utf-8")).get(
            "packages", {}
        )

    # Collect npm deps
    npm_rows: list[dict] = []
    for pj_path in pkg_jsons:
        rel_dir = pj_path.parent.relative_to(root).as_posix()
        ws = "" if rel_dir == "." else rel_dir
        pj = json.loads(pj_path.read_text(encoding="utf-8"))
        for sec in ("dependencies", "devDependencies", "peerDependencies"):
            for name, spec in pj.get(sec, {}).items():
                if str(spec).startswith(("file:", "link:", "workspace:")):
                    continue
                node_ws = pl_pkgs.get(f"{ws}/node_modules/{name}" if ws else f"node_modules/{name}")
                node_root = pl_pkgs.get(f"node_modules/{name}")
                locked = (node_ws or node_root or {}).get("version", "MISSING")
                npm_rows.append(
                    {
                        "manifest": pj_path.relative_to(root).as_posix(),
                        "section": sec,
                        "name": name,
                        "spec": spec,
                        "locked": locked,
                    }
                )

    # Load uv.lock if present
    uv_map: dict[str, str] = {}
    for ul_path in uv_locks:
        data = tomllib.loads(ul_path.read_text(encoding="utf-8"))
        pkgs = data.get("package", [])
        if not pkgs:
            anomalies.append(f"Empty uv.lock (0 packages): {ul_path.relative_to(root).as_posix()}")
        for p in pkgs:
            uv_map[norm_py(p["name"])] = p.get("version", "source")

    # Collect installed Python packages from current interpreter
    installed_py: dict[str, str] = {}
    for dist in importlib.metadata.distributions():
        if dist.metadata["Name"]:
            installed_py[norm_py(dist.metadata["Name"])] = dist.version

    # Collect internal Python package names
    internal_py: set[str] = set()
    py_data: list[tuple[Path, dict]] = []
    for pp in pyprojects:
        data = tomllib.loads(pp.read_text(encoding="utf-8"))
        py_data.append((pp, data))
        name = data.get("project", {}).get("name")
        if name:
            internal_py.add(norm_py(name))

    py_rows: list[dict] = []
    for pp, data in py_data:
        proj = data.get("project", {})
        if not proj:
            continue
        rel = pp.relative_to(root).as_posix()
        for req in proj.get("dependencies", []):
            name, extras, spec = parse_py_req(req)
            n = norm_py(name)
            if n in internal_py:
                continue
            py_rows.append(
                {
                    "manifest": rel,
                    "group": "dependencies",
                    "name": name,
                    "norm": n,
                    "extras": extras,
                    "spec": spec,
                    "locked": uv_map.get(n, "MISSING"),
                    "installed": installed_py.get(n, "NOT_INSTALLED"),
                }
            )
        for grp, reqs in proj.get("optional-dependencies", {}).items():
            for req in reqs:
                name, extras, spec = parse_py_req(req)
                n = norm_py(name)
                if n in internal_py:
                    continue
                py_rows.append(
                    {
                        "manifest": rel,
                        "group": f"optional:{grp}",
                        "name": name,
                        "norm": n,
                        "extras": extras,
                        "spec": spec,
                        "locked": uv_map.get(n, "MISSING"),
                        "installed": installed_py.get(n, "NOT_INSTALLED"),
                    }
                )

    npm_names = sorted({r["name"] for r in npm_rows})
    py_names = sorted({r["norm"] for r in py_rows})
    print(f"Querying {len(npm_names)} npm packages and {len(py_names)} PyPI packages...")

    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as ex:
        npm_reg = dict(zip(npm_names, ex.map(check_npm, npm_names), strict=False))
        py_reg = dict(zip(py_names, ex.map(check_pypi, py_names), strict=False))

    # Evaluate npm rows
    for r in npm_rows:
        reg = npm_reg[r["name"]]
        if not reg["ok"]:
            r["status"] = f"error:{reg['error']}"
            continue
        latest = reg["latest"]
        floor = extract_floor(r["spec"])
        r["latest"] = latest
        r["published"] = reg["published"]
        r["deprecated"] = reg["deprecated"]
        r["engines"] = reg["engines"]
        r["peerDependencies"] = reg["peerDependencies"]
        r["floor_exists"] = floor in reg["all_versions"] if floor else True
        r["bump_vs_spec"] = bump_kind(floor, latest) if floor else "unpinned"
        r["bump_vs_locked"] = bump_kind(r["locked"], latest)
        if not r["floor_exists"]:
            anomalies.append(
                f"Nonexistent npm floor: {r['manifest']} {r['name']}@{r['spec']} (latest={latest})"
            )
        if r["deprecated"]:
            anomalies.append(
                f"Deprecated npm package: {r['manifest']} {r['name']} — {r['deprecated']}"
            )

    # Evaluate py rows
    for r in py_rows:
        reg = py_reg[r["norm"]]
        if not reg["ok"]:
            r["status"] = f"error:{reg['error']}"
            continue
        latest = reg["latest"]
        floor = extract_floor(r["spec"])
        r["latest"] = latest
        r["published"] = reg["published"]
        r["requires_python"] = reg["requires_python"]
        r["floor_exists"] = floor in reg["all_releases"] if floor else True
        r["bump_vs_spec"] = bump_kind(floor, latest) if floor else "unpinned"
        cur_ref = r["installed"] if r["installed"] != "NOT_INSTALLED" else floor
        r["bump_vs_installed"] = bump_kind(cur_ref, latest)
        missing_extras = [e for e in r["extras"] if e not in reg["provides_extra"]]
        r["missing_extras"] = missing_extras
        if not r["floor_exists"]:
            anomalies.append(
                f"Nonexistent PyPI floor: {r['manifest']} {r['name']}{r['spec']} (latest={latest})"
            )
        if missing_extras:
            anomalies.append(
                f"Unknown/removed PyPI extra(s) on {r['name']}@{latest}: {missing_extras} "
                f"(available: {reg['provides_extra']})"
            )

    print("\n=== ANOMALIES ===")
    for a in anomalies or ["None detected."]:
        print(f"  - {a}")

    print("\n=== NPM UPGRADES ===")
    for r in npm_rows:
        if (
            r.get("bump_vs_spec") != "up-to-date"
            or r.get("bump_vs_locked") != "up-to-date"
            or r.get("deprecated")
        ):
            print(
                f"  {r['manifest']:30} | {r['name']:26} | spec={r['spec']:10} | lock={r['locked']:10} "
                f"-> {r.get('latest', 'ERR'):10} (spec:{r.get('bump_vs_spec')} lock:{r.get('bump_vs_locked')})"
            )

    print("\n=== PYTHON UPGRADES ===")
    for r in py_rows:
        if r.get("bump_vs_spec") != "up-to-date" or r.get("bump_vs_installed") != "up-to-date":
            print(
                f"  {r['manifest']:38} | {r['name']:36} | spec={r['spec']:11} | inst={r['installed']:13} "
                f"-> {r.get('latest', 'ERR'):10} (spec:{r.get('bump_vs_spec')} inst:{r.get('bump_vs_installed')}) "
                f"py={r.get('requires_python')}"
            )

    if args.out:
        payload = {
            "anomalies": anomalies,
            "npm": npm_rows,
            "python": py_rows,
        }
        args.out.write_text(json.dumps(payload, indent=2), encoding="utf-8")
        print(f"\nWrote JSON report to {args.out}")


if __name__ == "__main__":
    main()
