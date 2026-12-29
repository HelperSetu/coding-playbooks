"""Behaviour of the dependency audit, driven through its CLI with a fake registry."""

from __future__ import annotations

import contextlib
import io
import json
import sys
import tempfile
import unittest
import unittest.mock
import urllib.parse
import urllib.request
from pathlib import Path

mock = unittest.mock
SCRIPTS = Path(__file__).resolve().parents[1] / "skills/safe-dependency-upgrade/scripts"
sys.path.insert(0, str(SCRIPTS))

import audit_dependencies  # noqa: E402

NPM = {
    "left": {"latest": "1.2.0", "versions": ["1.0.0", "1.2.0"]},
    "major": {"latest": "3.0.0", "versions": ["2.0.0", "3.0.0"]},
    "old": {"latest": "1.0.0", "versions": ["1.0.0"], "deprecated": "use something else"},
}
PYPI = {
    "python-dateutil": {"releases": ["2.8.2", "2.9.0.post0"]},
    "tomli": {"releases": ["2.0.0", "2.2.1"]},
    "httpx": {"releases": ["0.28.0", "1.0.0rc1"], "extras": ["http2"]},
}


def fake_urlopen(request, timeout=0):
    url = request.full_url
    name = url.rstrip("/").split("/")
    if urllib.parse.urlsplit(url).hostname == "registry.npmjs.org":
        entry = NPM[name[-1]]
        meta = {"deprecated": entry.get("deprecated")}
        body = {
            "dist-tags": {"latest": entry["latest"]},
            "versions": {v: meta for v in entry["versions"]},
        }
    else:
        entry = PYPI[name[-2]]
        body = {
            "info": {"version": entry["releases"][-1], "provides_extra": entry.get("extras")},
            "releases": {v: [{"upload_time_iso_8601": "2026-01-02T00:00:00Z"}]
                         for v in entry["releases"]},
        }
    return contextlib.closing(io.BytesIO(json.dumps(body).encode()))


class AuditTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.tmp = Path(tmp.name)

    def write(self, root: Path, rel: str, content) -> None:
        path = root / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        text = content if isinstance(content, str) else json.dumps(content)
        path.write_text(text, encoding="utf-8")

    def audit(self, root: Path, urlopen=fake_urlopen) -> tuple[dict, str]:
        out = self.tmp / "report.json"
        stdout = io.StringIO()
        argv = ["audit", "--root", str(root), "--out", str(out)]
        with mock.patch.object(urllib.request, "urlopen", urlopen), \
                mock.patch.object(sys, "argv", argv), contextlib.redirect_stdout(stdout):
            audit_dependencies.main()
        return json.loads(out.read_text(encoding="utf-8")), stdout.getvalue()

    def project(self, root: Path, npm: dict | None = None, python: list | None = None) -> Path:
        if npm is not None:
            self.write(root, "package.json", {"dependencies": npm})
        if python is not None:
            deps = ", ".join(json.dumps(item) for item in python)
            self.write(root, "pyproject.toml",
                       f'[project]\nname = "demo"\ndependencies = [{deps}]\n')
        return root

    def test_classifies_upgrades_and_deprecations(self):
        root = self.project(self.tmp / "r", npm={"major": "^2.0.0", "old": "1.0.0"})
        report, text = self.audit(root)
        rows = {row["name"]: row for row in report["npm"]}
        self.assertEqual(rows["major"]["bump_vs_spec"], "major")
        self.assertIn("Deprecated npm package", text)

    def test_finds_manifests_when_the_checkout_sits_under_a_skipped_directory_name(self):
        root = self.project(self.tmp / "build" / "repo", npm={"left": "1.2.0"})
        report, _ = self.audit(root)
        self.assertEqual([row["name"] for row in report["npm"]], ["left"])

    def test_still_skips_vendored_manifests(self):
        root = self.project(self.tmp / "r", npm={"left": "1.2.0"})
        self.write(root, "node_modules/x/package.json", {"dependencies": {"major": "2.0.0"}})
        report, _ = self.audit(root)
        self.assertEqual([row["name"] for row in report["npm"]], ["left"])

    def test_partial_floors_are_not_reported_as_nonexistent(self):
        root = self.project(self.tmp / "r", npm={"left": "^1.2", "major": "~2"})
        report, _ = self.audit(root)
        self.assertEqual([a for a in report["anomalies"] if "Nonexistent" in a], [])
        rows = {row["name"]: row for row in report["npm"]}
        self.assertEqual(rows["left"]["bump_vs_spec"], "up-to-date")

    def test_reports_a_floor_that_was_never_published(self):
        root = self.project(self.tmp / "r", npm={"left": "~1.1.0"})
        report, _ = self.audit(root)
        self.assertTrue(any("Nonexistent npm floor" in a for a in report["anomalies"]))

    def test_environment_markers_and_upper_bounds_are_not_floors(self):
        root = self.project(self.tmp / "r", python=[
            'tomli; python_version < "3.11"', "python-dateutil<9"])
        report, _ = self.audit(root)
        self.assertEqual([a for a in report["anomalies"] if "Nonexistent" in a], [])

    def test_a_post_release_is_the_latest_release(self):
        root = self.project(self.tmp / "r", python=["python-dateutil>=2.8.2"])
        report, _ = self.audit(root)
        self.assertEqual(report["python"][0]["latest"], "2.9.0.post0")

    def test_prereleases_and_removed_extras(self):
        root = self.project(self.tmp / "r", python=["httpx[brotli]>=0.28.0"])
        report, _ = self.audit(root)
        self.assertEqual(report["python"][0]["latest"], "0.28.0")
        self.assertTrue(any("extra" in a for a in report["anomalies"]))

    def test_a_failed_lookup_is_never_reported_as_clean(self):
        def offline(request, timeout=0):
            raise OSError("network unreachable")

        root = self.project(self.tmp / "r", npm={"left": "1.2.0"}, python=["tomli"])
        report, text = self.audit(root, urlopen=offline)
        self.assertEqual(len([a for a in report["anomalies"] if "Lookup failed" in a]), 2)
        self.assertNotIn("None detected", text)

    def test_skips_local_and_non_registry_specs(self):
        root = self.project(self.tmp / "r", npm={
            "a": "workspace:*", "b": "file:../b", "c": "git+https://example.com/c.git",
            "d": "npm:left@^1.0.0", "left": "1.2.0"})
        report, _ = self.audit(root)
        self.assertEqual([row["name"] for row in report["npm"]], ["left"])

    def test_reads_lockfiles(self):
        root = self.project(self.tmp / "r", npm={"left": "^1.0.0"}, python=["tomli>=2.0.0"])
        self.write(root, "package-lock.json",
                   {"packages": {"node_modules/left": {"version": "1.0.0"}}})
        self.write(root, "uv.lock", '[[package]]\nname = "tomli"\nversion = "2.0.0"\n')
        self.write(root, "sub/package-lock.json", {"packages": {}})
        self.write(root, "sub/uv.lock", "version = 1\n")
        report, _ = self.audit(root)
        self.assertEqual(report["npm"][0]["locked"], "1.0.0")
        self.assertEqual(report["python"][0]["locked"], "2.0.0")
        self.assertTrue(any("Multiple package-lock" in a for a in report["anomalies"]))
        self.assertTrue(any("Empty uv.lock" in a for a in report["anomalies"]))


if __name__ == "__main__":
    unittest.main()
