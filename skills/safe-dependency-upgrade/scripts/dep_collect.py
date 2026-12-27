# Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0)
"""Discovery of manifests and lockfiles, and the dependencies they declare."""

from __future__ import annotations

import importlib.metadata
import json
import tomllib
from pathlib import Path

from dep_registry import norm_py, parse_py_req

SKIP_DIRS = {
    "node_modules", ".venv", "venv", "dist", "build", ".git", ".astro", ".angular",
    "__pycache__", ".pytest_cache", ".mypy_cache", ".ruff_cache",
}
NPM_SECTIONS = ("dependencies", "devDependencies", "peerDependencies")


def find_files(root: Path, filename: str) -> list[Path]:
    # Only directories inside the repository are skipped: the checkout itself
    # may well live under a folder called "build" or "dist".
    return sorted(
        path
        for path in root.rglob(filename)
        if not SKIP_DIRS.intersection(path.relative_to(root).parts)
    )


def _relative(path: Path, root: Path) -> str:
    return path.relative_to(root).as_posix()


def collect_npm(root: Path, anomalies: list[str]) -> list[dict]:
    locks = find_files(root, "package-lock.json")
    if len(locks) > 1:
        names = ", ".join(_relative(path, root) for path in locks)
        anomalies.append(f"Multiple package-lock.json files found: {names}")

    locked_packages: dict = {}
    root_lock = root / "package-lock.json"
    if root_lock.exists():
        locked_packages = json.loads(root_lock.read_text(encoding="utf-8")).get("packages", {})

    rows: list[dict] = []
    for manifest in find_files(root, "package.json"):
        workspace = _relative(manifest.parent, root)
        prefix = "" if workspace == "." else f"{workspace}/"
        data = json.loads(manifest.read_text(encoding="utf-8"))
        for section in NPM_SECTIONS:
            for name, spec in data.get(section, {}).items():
                # "workspace:", "file:", "git+https:", "npm:" and URLs are not
                # plain registry ranges, which never contain a colon.
                if ":" in str(spec):
                    continue
                entry = (locked_packages.get(f"{prefix}node_modules/{name}")
                         or locked_packages.get(f"node_modules/{name}") or {})
                rows.append({
                    "manifest": _relative(manifest, root),
                    "section": section,
                    "name": name,
                    "spec": str(spec),
                    "locked": entry.get("version", "MISSING"),
                })
    return rows


def _uv_versions(root: Path, anomalies: list[str]) -> dict[str, str]:
    versions: dict[str, str] = {}
    for lock in find_files(root, "uv.lock"):
        packages = tomllib.loads(lock.read_text(encoding="utf-8")).get("package", [])
        if not packages:
            anomalies.append(f"Empty uv.lock (0 packages): {_relative(lock, root)}")
        for package in packages:
            versions[norm_py(package["name"])] = package.get("version", "source")
    return versions


def collect_python(root: Path, anomalies: list[str]) -> list[dict]:
    locked = _uv_versions(root, anomalies)
    installed = {
        norm_py(dist.metadata["Name"]): dist.version
        for dist in importlib.metadata.distributions()
        if dist.metadata["Name"]
    }
    projects = [
        (path, tomllib.loads(path.read_text(encoding="utf-8")).get("project", {}))
        for path in find_files(root, "pyproject.toml")
    ]
    internal = {norm_py(project["name"]) for _, project in projects if project.get("name")}

    rows: list[dict] = []
    for path, project in projects:
        groups = [("dependencies", project.get("dependencies", []))]
        groups += [
            (f"optional:{name}", requirements)
            for name, requirements in project.get("optional-dependencies", {}).items()
        ]
        for group, requirements in groups:
            for requirement in requirements:
                name, extras, spec = parse_py_req(requirement)
                key = norm_py(name)
                if key in internal:
                    continue
                rows.append({
                    "manifest": _relative(path, root),
                    "group": group,
                    "name": name,
                    "norm": key,
                    "extras": extras,
                    "spec": spec,
                    "locked": locked.get(key, "MISSING"),
                    "installed": installed.get(key, "NOT_INSTALLED"),
                })
    return rows
