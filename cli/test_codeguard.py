"""Unit tests for the CodeGuard CLI. Run: python3 -m unittest cli.test_codeguard
or from the repo root: python3 -m unittest discover -s cli -v
All secrets below are fake, labelled test fixtures."""

import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import codeguard  # noqa: E402


class TestEntropy(unittest.TestCase):
    def test_repeated_string_is_zero(self):
        self.assertEqual(codeguard.shannon_entropy("aaaaaaaa"), 0.0)

    def test_random_string_is_high(self):
        self.assertGreater(codeguard.shannon_entropy("xK9mQ2vLp7RtYw4ZbN8sHd3Fg6Jc"), 4.5)

    def test_uuid_and_url_not_candidates(self):
        line = 'id = "550e8400-e29b-41d4-a716-446655440000" url = "https://example.com/some/long/path"'
        self.assertEqual(codeguard.extract_candidates(line), [])


class TestScanText(unittest.TestCase):
    def rules_hit(self, text):
        return {f.rule_id for f in codeguard.scan_text(text, "fixture.js")}

    def test_aws_key_critical_and_redacted(self):
        findings = codeguard.scan_text('const k = "AKIAIOSFODNN7EXAMPLE";', "a.js")
        self.assertIn("aws-key", {f.rule_id for f in findings})
        self.assertNotIn("AKIAIOSFODNN7EXAMPLE", findings[0].snippet)

    def test_eval_and_innerhtml(self):
        hits = self.rules_hit("eval(x);\nel.innerHTML = y;")
        self.assertIn("eval", hits)
        self.assertIn("innerhtml", hits)

    def test_sql_concatenation(self):
        hits = self.rules_hit('q = "SELECT * FROM users WHERE id = " + userId;')
        self.assertIn("sql-concat", hits)

    def test_clean_code_no_findings(self):
        code = 'const name = process.env.NAME;\nconsole.log("hello", name);'
        self.assertEqual(codeguard.scan_text(code, "clean.js"), [])

    def test_entropy_finding_has_value(self):
        findings = codeguard.scan_text(
            'seed = "xK9mQ2vLp7RtYw4ZbN8sHd3Fg6Jc"', "a.js")
        entropy = [f for f in findings if f.rule_id == "high-entropy-string"]
        self.assertEqual(len(entropy), 1)
        self.assertGreaterEqual(entropy[0].entropy, 4.5)


class TestCliExitCodes(unittest.TestCase):
    def run_cli(self, files, extra=()):
        with tempfile.TemporaryDirectory() as tmp:
            paths = []
            for name, content in files.items():
                path = os.path.join(tmp, name)
                with open(path, "w", encoding="utf-8") as handle:
                    handle.write(content)
                paths.append(path)
            return codeguard.main(paths + list(extra))

    def test_clean_exits_zero(self):
        self.assertEqual(self.run_cli({"a.js": "const x = 1;"}), 0)

    def test_critical_exits_one(self):
        self.assertEqual(
            self.run_cli({"a.js": 'k = "AKIAIOSFODNN7EXAMPLE";'}), 1)

    def test_missing_path_exits_two(self):
        self.assertEqual(codeguard.main(["/definitely/not/here"]), 2)

    def test_fail_on_critical_ignores_medium(self):
        code = "el.innerHTML = y;"
        self.assertEqual(self.run_cli({"a.js": code}, ["--fail-on", "critical"]), 0)
        self.assertEqual(self.run_cli({"a.js": code}, ["--fail-on", "medium"]), 1)

    def test_json_output_shape(self):
        import io
        from contextlib import redirect_stdout
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "a.js")
            with open(path, "w", encoding="utf-8") as handle:
                handle.write('k = "AKIAIOSFODNN7EXAMPLE";')
            buf = io.StringIO()
            with redirect_stdout(buf):
                codeguard.main([path, "--format", "json"])
            payload = json.loads(buf.getvalue())
            self.assertEqual(payload["counts"]["critical"], 1)
            self.assertEqual(payload["findings"][0]["rule_id"], "aws-key")


if __name__ == "__main__":
    unittest.main()
