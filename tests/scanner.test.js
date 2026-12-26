"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { RULES, RECOMMENDED_GITIGNORE, SAMPLE_FILES } = require("../assets/js/rules.js");
const { scanCode, severityCounts, checkGitignore, analyseDeps, redactSnippet } = require("../assets/js/scanner.js");

const scan = (content, name) => scanCode([{ name: name || "a.js", content }], RULES);
const ids = (findings) => findings.map((f) => f.ruleId);

test("sample files trigger the expected rule families", () => {
  const found = ids(scanCode(SAMPLE_FILES, RULES));
  for (const id of ["aws-key", "github-token", "openai-key", "generic-secret", "eval", "innerhtml", "document-write", "sql-concat", "http-url", "unsafe-deser", "weak-hash"]) {
    assert.ok(found.includes(id), "expected rule " + id);
  }
});
test("findings carry file, 1-based line and severity", () => {
  const f = scan('const a = 1;\nconst k = "AKIAIOSFODNN7EXAMPLE";')[0];
  assert.equal(f.file, "a.js"); assert.equal(f.line, 2); assert.equal(f.severity, "critical");
});
test("secret values are redacted in snippets by default", () => {
  const f = scan('const password = "superSecret123";')[0];
  assert.ok(!f.snippet.includes("superSecret123"));
  assert.ok(redactSnippet('key = "AKIAIOSFODNN7EXAMPLE"').includes("••••"));
});
test("placeholders and env lookups are not flagged as secrets", () => {
  assert.equal(scan('const password = "your-password-here";').length, 0);
  assert.equal(scan("const apiKey = process.env.API_KEY;").length, 0);
});
test("clean code produces zero findings", () => {
  assert.equal(scan("const x = document.createElement('div');\nx.textContent = name;").length, 0);
});
test("localhost http is allowed, public http is flagged", () => {
  assert.equal(scan('fetch("http://localhost:3000/api")').length, 0);
  assert.ok(ids(scan('fetch("http://api.example.com")')).includes("http-url"));
});
test("severityCounts totals correctly", () => {
  const c = severityCounts(scanCode(SAMPLE_FILES, RULES));
  assert.equal(c.total, c.critical + c.high + c.medium + c.low);
  assert.ok(c.critical >= 3);
});
test("gitignore checker reports missing entries and improves file", () => {
  const r = checkGitignore("node_modules/\n", RECOMMENDED_GITIGNORE);
  assert.ok(r.missing.includes(".env")); assert.ok(r.missing.includes("*.pem"));
  assert.ok(!r.missing.includes("node_modules/"));
  assert.ok(r.improved.includes(".env"));
});
test("complete gitignore reports nothing missing", () => {
  const r = checkGitignore(RECOMMENDED_GITIGNORE.join("\n"), RECOMMENDED_GITIGNORE);
  assert.equal(r.missing.length, 0);
});
test("dependency analysis flags wildcard, latest, git source and 0.x", () => {
  const rows = analyseDeps({ dependencies: { a: "*", b: "latest", c: "github:x/y", d: "0.9.1", e: "^4.18.2" } });
  const byName = Object.fromEntries(rows.map((r) => [r.name, r.flags.length]));
  assert.ok(byName.a > 0 && byName.b > 0 && byName.c > 0 && byName.d > 0);
  assert.equal(byName.e, 0);
});
test("custom regex rule works through scanCode", () => {
  const custom = [{ id: "c1", name: "Internal token", severity: "high", pattern: "INT-[0-9]{8}", why: "w", fix: "f" }];
  assert.equal(scanCode([{ name: "x.txt", content: "token INT-12345678 here" }], custom).length, 1);
});
test("invalid custom regex is skipped, not fatal", () => {
  const bad = [{ id: "bad", name: "Bad", severity: "low", pattern: "([", why: "w", fix: "f" }];
  assert.equal(scanCode([{ name: "x", content: "hello" }], bad).length, 0);
});

const { shannonEntropy, extractCandidates, ENTROPY_THRESHOLD } = require("../assets/js/scanner.js");

test("shannonEntropy: repeated string is 0, random string is high", () => {
  assert.equal(shannonEntropy("aaaaaaaaaaaaaaaaaaaa"), 0);
  assert.ok(shannonEntropy("xK9mQ2vLp7RtYw4ZbN8sHd3Fg6Jc") >= ENTROPY_THRESHOLD);
  assert.ok(shannonEntropy("passwordpassword123") < ENTROPY_THRESHOLD);
});
test("high-entropy unknown-format secret is flagged with entropy value", () => {
  const f = scan('const seed = "xK9mQ2vLp7RtYw4ZbN8sHd3Fg6Jc";');
  const hit = f.find((x) => x.ruleId === "high-entropy-string");
  assert.ok(hit, "expected entropy finding");
  assert.ok(hit.entropy >= ENTROPY_THRESHOLD);
  assert.ok(!hit.snippet.includes("xK9mQ2vLp7RtYw4ZbN8sHd3Fg6Jc"), "candidate must be redacted");
});
test("low-entropy strings are not flagged", () => {
  assert.equal(scan('const msg = "hellohellohellohellohello";').length, 0);
  assert.equal(scan('const label = "aaaaaaaaaaaaaaaaaaaaaaaa";').length, 0);
});
test("UUIDs and URLs are not entropy-flagged", () => {
  const f = scan('const id = "550e8400-e29b-41d4-a716-446655440000";');
  assert.ok(!ids(f).includes("high-entropy-string"));
});
test("known-format secret line is not double-flagged by entropy", () => {
  const f = scan('const k = "AKIAIOSFODNN7EXAMPLE";');
  assert.ok(ids(f).includes("aws-key"));
  assert.ok(!ids(f).includes("high-entropy-string"));
});
test("extractCandidates ignores short and placeholder strings", () => {
  assert.equal(extractCandidates('const a = "short";').length, 0);
  assert.equal(extractCandidates('const a = "your-api-key-goes-here-ok";').length, 0);
});
