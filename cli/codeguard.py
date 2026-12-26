#!/usr/bin/env python3
"""CodeGuard CLI — scan files for leaked secrets and unsafe patterns.

A Python (standard library only) companion to the browser scanner. It
mirrors the same 15 rules: 14 readable regex patterns plus Shannon-entropy
analysis for unknown-format secrets. Nothing is uploaded; scanning is
local, findings redact secret values by default.

Usage:
    codeguard.py [PATH ...] [--format text|json] [--fail-on SEVERITY]
                 [--exclude GLOB ...] [--no-redact]

Exit codes (CI-friendly):
    0  no findings at or above --fail-on (default: high)
    1  findings at or above --fail-on
    2  usage / IO error (missing path, unreadable file)

Examples:
    python3 cli/codeguard.py src/                 # scan a directory tree
    python3 cli/codeguard.py app.js --fail-on critical
    python3 cli/codeguard.py . --format json > findings.json
"""

from __future__ import annotations

import argparse
import fnmatch
import json
import math
import os
import re
import sys
from collections import Counter
from dataclasses import asdict, dataclass

SEVERITY_ORDER = {"low": 1, "medium": 2, "high": 3, "critical": 4}

# id, name, severity, pattern, fix — kept in sync with assets/js/rules.js.
RULES = [
    ("aws-key", "Hardcoded AWS access key", "critical", r"AKIA[0-9A-Z]{16}",
     "Revoke the key in AWS IAM, use environment variables / IAM roles, purge git history."),
    ("github-token", "Hardcoded GitHub token", "critical",
     r"(ghp_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{30,})",
     "Revoke the token, use a CI secret, purge git history."),
    ("openai-key", "Hardcoded OpenAI-style API key", "critical",
     r"sk-(proj-)?[A-Za-z0-9_-]{20,}",
     "Rotate the key, call the API from your backend, read it from an environment variable."),
    ("private-key", "Private key material in code", "critical",
     r"-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----",
     "Revoke/rotate the key pair, store keys outside the repo, add *.pem to .gitignore."),
    ("generic-secret", "Hardcoded password / secret assignment", "high",
     r"(password|passwd|pwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token)"
     r"\s*[:=]\s*[\"'][^\"'\s]{6,}[\"']",
     "Read it from an environment variable and rotate the exposed value."),
    ("eval", "Use of eval()", "high", r"\beval\s*\(",
     "Replace with JSON.parse, a lookup table, or a proper parser."),
    ("sql-concat", "SQL query built by string concatenation", "high",
     r"(SELECT|INSERT INTO|UPDATE|DELETE FROM)[^\"'\n]*[\"']\s*(\+|\$\{)"
     r"|[\"'][^\"'\n]*(SELECT|INSERT INTO|UPDATE|DELETE FROM)[^\"'\n]*[\"']\s*(\+|\$\{)",
     "Use parameterised queries / prepared statements with placeholders."),
    ("shell-concat", "Shell command built by concatenation", "high",
     r"(exec|execSync|spawn|system|popen)\s*\([^)\n]*(\+|\$\{|%\s*\()",
     "Use argument arrays and validate input against an allowlist."),
    ("unsafe-deser", "Unsafe deserialization", "high",
     r"(pickle\.loads?|yaml\.load\s*\((?![^)\n]*SafeLoader)|unserialize\s*\("
     r"|Marshal\.load|ObjectInputStream|readObject\s*\()",
     "Use safe formats (JSON) or safe loaders (yaml.safe_load)."),
    ("innerhtml", "innerHTML assignment (XSS risk)", "medium", r"\.innerHTML\s*\+?=",
     "Use textContent, or sanitise with a trusted library first."),
    ("dangerous-html", "dangerouslySetInnerHTML (XSS risk)", "medium",
     r"dangerouslySetInnerHTML",
     "Render text normally, or sanitise the HTML first."),
    ("document-write", "document.write()", "medium", r"document\.write(ln)?\s*\(",
     "Create DOM nodes with createElement/textContent instead."),
    ("weak-hash", "Weak hash function (MD5/SHA1)", "low",
     r"(createHash\s*\(\s*[\"'](md5|sha1)[\"']|hashlib\.(md5|sha1)\s*\("
     r"|MessageDigest\.getInstance\s*\(\s*\"(MD5|SHA1)\")",
     "Use SHA-256+ for integrity and bcrypt/argon2/scrypt for passwords."),
    ("http-url", "Plain http:// URL", "low",
     r"http://(?!localhost|127\.0\.0\.1|www\.w3\.org)[A-Za-z0-9.-]+",
     "Use https:// everywhere."),
]
COMPILED = [(rid, name, sev, re.compile(pat, re.IGNORECASE), fix)
            for rid, name, sev, pat, fix in RULES]
# Only secret-bearing rules get their match masked; pattern rules
# (eval, innerHTML, ...) show the line as-is so the finding is readable.
SECRET_RULES = {"aws-key", "github-token", "openai-key", "private-key",
                "generic-secret"}

ENTROPY_THRESHOLD = 4.5
ENTROPY_MIN_LENGTH = 20
UUID_RE = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", re.I)
PLACEHOLDER_RE = re.compile(
    r"(example|placeholder|your[_-]?|xxxx|changeme|fake|sample|dummy|test[_-]?key)", re.I)
QUOTED_RE = re.compile(r"[\"'`]([^\"'`\s]{16,})[\"'`]")
BARE_RE = re.compile(r"[A-Za-z0-9+/_=-]{24,}")

SKIP_DIRS = {".git", "node_modules", "__pycache__", ".venv", "dist", "build"}
BINARY_EXTS = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".pdf",
               ".zip", ".gz", ".woff", ".woff2", ".mp4", ".pyc"}


@dataclass
class Finding:
    rule_id: str
    rule: str
    severity: str
    file: str
    line: int
    snippet: str
    fix: str
    entropy: float | None = None


def shannon_entropy(text: str) -> float:
    """Shannon entropy in bits per character (0 for empty/repeated)."""
    if not text:
        return 0.0
    counts = Counter(text)
    n = len(text)
    return -sum((c / n) * math.log2(c / n) for c in counts.values())


def char_classes(text: str) -> int:
    """How many of lower/upper/digit/symbol classes appear in text."""
    return sum(bool(re.search(p, text)) for p in
               (r"[a-z]", r"[A-Z]", r"[0-9]", r"[^A-Za-z0-9]"))


def extract_candidates(line: str) -> list[str]:
    """Possible secret strings on a line, minus UUIDs/URLs/placeholders."""
    found = [m.group(1) for m in QUOTED_RE.finditer(line)]
    for bare in BARE_RE.findall(line):
        if bare not in found:
            found.append(bare)
    return [c for c in found
            if len(c) >= ENTROPY_MIN_LENGTH
            and not UUID_RE.match(c)
            and not re.match(r"(https?|www\.)", c, re.I)
            and not PLACEHOLDER_RE.search(c)]


def redact(snippet: str, secrets: list[str]) -> str:
    """Mask matched secret values, keeping a short prefix for context."""
    out = snippet.strip()
    for secret in secrets:
        if len(secret) > 8:
            out = out.replace(secret, secret[:4] + "•" * min(len(secret) - 4, 16))
    return out[:200]


def scan_text(text: str, filename: str, do_redact: bool = True) -> list[Finding]:
    """Scan one file's text line by line; return findings in line order."""
    findings: list[Finding] = []
    for lineno, line in enumerate(text.splitlines(), start=1):
        matched_here = False
        for rid, name, sev, pattern, fix in COMPILED:
            match = pattern.search(line)
            if match:
                matched_here = True
                snippet = (redact(line, [match.group(0)])
                           if do_redact and rid in SECRET_RULES
                           else line.strip()[:200])
                findings.append(Finding(rid, name, sev, filename, lineno, snippet, fix))
        if matched_here:
            continue  # known-format hit on this line; don't double-flag entropy
        for candidate in extract_candidates(line):
            entropy = shannon_entropy(candidate)
            if entropy >= ENTROPY_THRESHOLD and char_classes(candidate) >= 3:
                snippet = redact(line, [candidate]) if do_redact else line.strip()[:200]
                findings.append(Finding(
                    "high-entropy-string",
                    "High-entropy string (possible unknown-format secret)",
                    "high", filename, lineno, snippet,
                    "If real: rotate it and move it to an environment variable. "
                    "If a harmless hash/ID/fixture, note that and ignore.",
                    entropy=round(entropy, 2)))
    return findings


def iter_files(paths: list[str], excludes: list[str]):
    """Yield scannable file paths from files/directories, honouring excludes."""
    for path in paths:
        if os.path.isfile(path):
            candidates = [path]
        elif os.path.isdir(path):
            candidates = []
            for root, dirs, files in os.walk(path):
                dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
                candidates.extend(os.path.join(root, f) for f in sorted(files))
        else:
            raise FileNotFoundError(path)
        for candidate in candidates:
            if os.path.splitext(candidate)[1].lower() in BINARY_EXTS:
                continue
            if any(fnmatch.fnmatch(candidate, pat) or
                   fnmatch.fnmatch(os.path.basename(candidate), pat)
                   for pat in excludes):
                continue
            yield candidate


def scan_paths(paths: list[str], excludes: list[str],
               do_redact: bool = True) -> list[Finding]:
    """Scan every file under paths; unreadable/binary files are skipped."""
    findings: list[Finding] = []
    for filepath in iter_files(paths, excludes):
        try:
            with open(filepath, encoding="utf-8", errors="strict") as handle:
                text = handle.read()
        except (OSError, UnicodeDecodeError):
            continue
        findings.extend(scan_text(text, filepath, do_redact))
    return findings


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="codeguard", description="Scan files for secrets and unsafe patterns.")
    parser.add_argument("paths", nargs="*", default=["."],
                        help="files or directories to scan (default: .)")
    parser.add_argument("--format", choices=("text", "json"), default="text")
    parser.add_argument("--fail-on", choices=tuple(SEVERITY_ORDER), default="high",
                        help="exit 1 if any finding is at/above this severity")
    parser.add_argument("--exclude", action="append", default=[], metavar="GLOB",
                        help="glob to skip (repeatable), e.g. 'tests/*'")
    parser.add_argument("--no-redact", action="store_true",
                        help="show full matched values (dangerous in CI logs)")
    args = parser.parse_args(argv)

    try:
        findings = scan_paths(args.paths, args.exclude, do_redact=not args.no_redact)
    except FileNotFoundError as exc:
        print(f"codeguard: no such path: {exc}", file=sys.stderr)
        return 2

    counts = Counter(f.severity for f in findings)
    if args.format == "json":
        print(json.dumps({
            "findings": [asdict(f) for f in findings],
            "counts": {sev: counts.get(sev, 0) for sev in SEVERITY_ORDER},
            "total": len(findings),
        }, indent=2))
    else:
        for f in findings:
            extra = f" (entropy {f.entropy} bits/char)" if f.entropy else ""
            print(f"{f.file}:{f.line}: [{f.severity.upper()}] {f.rule}{extra}")
            print(f"    {f.snippet}")
            print(f"    fix: {f.fix}")
        print(f"\n{len(findings)} finding(s): " + ", ".join(
            f"{sev} {counts.get(sev, 0)}" for sev in
            ("critical", "high", "medium", "low")))

    threshold = SEVERITY_ORDER[args.fail_on]
    return 1 if any(SEVERITY_ORDER[f.severity] >= threshold for f in findings) else 0


if __name__ == "__main__":
    sys.exit(main())
