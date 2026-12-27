# Source: https://github.com/HelperSetu/coding-playbooks (Apache-2.0)
"""Version parsing and the npm / PyPI registry lookups."""

from __future__ import annotations

import json
import re
import urllib.parse
import urllib.request

_VERSION = re.compile(r"^(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:\.(\d+))?")
# An operator, if any, followed by a release number.
_CONSTRAINT = re.compile(r"(<=|>=|==|!=|~=|<|>|=|\^|~)?\s*v?(\d+(?:\.\d+)*)")
_UPPER_OR_EXCLUDING = {"<", "<=", "!="}


def norm_py(name: str) -> str:
    return re.sub(r"[-_.]+", "-", name).lower()


def parse_ver_tuple(version: str) -> tuple[int, ...]:
    match = _VERSION.match(version.strip().lstrip("v"))
    if not match:
        return (0,)
    return tuple(int(part) for part in match.groups() if part is not None)


def _padded(version: str) -> tuple[int, ...]:
    parts = parse_ver_tuple(version)
    return (parts + (0, 0, 0, 0))[:4]


def is_py_prerelease(version: str) -> bool:
    # Post releases (1.0.post1) are final releases and must not be excluded.
    return bool(re.search(r"(a\d|b\d|rc\d|dev\d|alpha|beta|pre)", version, re.IGNORECASE))


def bump_kind(current: str, latest: str) -> str:
    if not current or current in ("MISSING", "NOT_INSTALLED", "UNKNOWN", "unpinned"):
        return "new/unknown"
    have, want = _padded(current), _padded(latest)
    if have == want:
        return "up-to-date"
    if want < have:
        return "other"
    if want[0] > have[0]:
        return "major"
    return "minor" if want[1] > have[1] else "patch"


def extract_floor(spec: str) -> str:
    """The lowest release a requirement allows, or "" when it sets no floor."""
    for operator, version in _CONSTRAINT.findall(spec.split(";")[0]):
        if operator not in _UPPER_OR_EXCLUDING:
            return version
    return ""


def floor_exists(floor: str, published: set[str]) -> bool:
    """True if the floor, possibly partial such as "1.2", matches a release."""
    if floor in published:
        return True
    given = parse_ver_tuple(floor)
    return any(_padded(version)[: len(given)] == given for version in published)


def parse_py_req(requirement: str) -> tuple[str, list[str], str]:
    text = requirement.split(";")[0].strip()
    match = re.match(r"^([A-Za-z0-9_.\-]+)(?:\[([^\]]+)\])?(.*)$", text)
    if not match:
        return text, [], ""
    extras = [extra.strip() for extra in (match.group(2) or "").split(",") if extra.strip()]
    return match.group(1), extras, match.group(3).strip()


def fetch_json(url: str) -> dict:
    # The callers only build https URLs on the two official registry hosts.
    request = urllib.request.Request(url, headers={"User-Agent": "safe-dependency-upgrade/1.0"})  # noqa: S310
    with urllib.request.urlopen(request, timeout=20) as response:  # noqa: S310
        return json.loads(response.read().decode("utf-8"))


def check_npm(package: str) -> dict:
    url = f"https://registry.npmjs.org/{urllib.parse.quote(package, safe='@/')}"
    try:
        data = fetch_json(url)
        latest = data.get("dist-tags", {}).get("latest", "")
        versions = data.get("versions", {})
        meta = versions.get(latest, {})
        return {
            "ok": True,
            "latest": latest,
            "published": data.get("time", {}).get(latest, "")[:10],
            "deprecated": meta.get("deprecated"),
            "engines": meta.get("engines"),
            "peerDependencies": meta.get("peerDependencies"),
            "releases": set(versions),
        }
    except Exception as exc:  # any failure is reported, never treated as clean
        return {"ok": False, "error": str(exc)}


def check_pypi(package: str) -> dict:
    url = f"https://pypi.org/pypi/{urllib.parse.quote(package)}/json"
    try:
        data = fetch_json(url)
        info = data.get("info", {})
        releases = data.get("releases", {})
        stable = [
            version
            for version, files in releases.items()
            if files and not all(f.get("yanked") for f in files) and not is_py_prerelease(version)
        ]
        latest = info.get("version", "")
        if stable:
            latest = max(reversed(stable), key=_padded)
        files = releases.get(latest, [])
        return {
            "ok": True,
            "latest": latest,
            "published": files[0].get("upload_time_iso_8601", "")[:10] if files else "",
            "requires_python": info.get("requires_python"),
            "provides_extra": info.get("provides_extra") or [],
            "releases": set(releases),
        }
    except Exception as exc:  # any failure is reported, never treated as clean
        return {"ok": False, "error": str(exc)}
