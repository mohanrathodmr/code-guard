"use strict";
/* CodeGuard modular build — classic scripts, no bundler, no CDN. */
(function(g){
/* assets/js/scanner.js — pure scanning logic (unit-tested in tests/) */
const PLACEHOLDER = /(example|your[_-]?|xxx+|changeme|placeholder|dummy|fake|sample|test123|password123|<[^>]+>|\$\{|process\.env|os\.environ)/i;

/**
 * Mask known secret formats in a line before it is shown or stored.
 * @param {string} line - Raw source line.
 * @returns {string} Trimmed line (max 180 chars) with secrets masked.
 */
function redactSnippet(line) {
  return line
    .replace(/AKIA[0-9A-Z]{16}/g, "AKIA••••••••••••")
    .replace(/(ghp_|github_pat_)[A-Za-z0-9_]+/g, "$1••••••••")
    .replace(/sk-(proj-)?[A-Za-z0-9_-]{8,}/g, "sk-••••••••")
    .replace(/((?:password|passwd|pwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token)\s*[:=]\s*["'])[^"']+(["'])/gi, "$1••••••••$2")
    .trim().slice(0, 180);
}


/* --- Entropy-based secret detection (see docs/METHOD.md) ---
   Pattern rules only catch known key formats. A random-looking string
   assigned in code may be a secret in an unknown format, so candidate
   strings are scored with Shannon entropy (bits per character).
   Flag when: length >= 20 AND entropy >= 4.5 AND >= 3 character classes
   (lower/upper/digit/symbol). English text and repeated strings score
   far below 4.5; random base62/base64 secrets typically score above it. */
const ENTROPY_THRESHOLD = 4.5;
const ENTROPY_MIN_LENGTH = 20;
/**
 * Shannon entropy of a string, in bits per character.
 * @param {string} str - Candidate secret string.
 * @returns {number} 0 for empty/repeated strings; random base62 secrets score > 4.5.
 */
function shannonEntropy(str) {
  const s = String(str || "");
  if (!s.length) return 0;
  const freq = {};
  for (const ch of s) freq[ch] = (freq[ch] || 0) + 1;
  let h = 0;
  for (const ch of Object.keys(freq)) {
    const p = freq[ch] / s.length;
    h -= p * Math.log2(p);
  }
  return h;
}
/**
 * Count character classes present (lower, upper, digit, symbol).
 * @param {string} s
 * @returns {number} 0-4.
 */
function charClasses(s) {
  let n = 0;
  if (/[a-z]/.test(s)) n++;
  if (/[A-Z]/.test(s)) n++;
  if (/[0-9]/.test(s)) n++;
  if (/[^A-Za-z0-9]/.test(s)) n++;
  return n;
}
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/**
 * Extract possible secret strings from a line, excluding UUIDs, URLs
 * and obvious placeholders.
 * @param {string} line
 * @returns {string[]} Candidates of length >= ENTROPY_MIN_LENGTH.
 */
function extractCandidates(line) {
  const out = [];
  const quoted = String(line).match(/["'`]([^"'`\s]{16,})["'`]/g) || [];
  for (const q of quoted) out.push(q.slice(1, -1));
  const bare = String(line).match(/[A-Za-z0-9+/_=-]{24,}/g) || [];
  for (const b of bare) if (!out.includes(b)) out.push(b);
  return out.filter((c) =>
    c.length >= ENTROPY_MIN_LENGTH &&
    !UUID_RE.test(c) &&
    !/^(https?|www\.)/i.test(c) &&
    !PLACEHOLDER.test(c));
}
/**
 * Entropy-check every candidate on a line.
 * @param {string} line
 * @param {object} rule - The high-entropy rule definition (unused, kept for symmetry).
 * @returns {Array<{candidate: string, entropy: number}>}
 */
function entropyFindingsForLine(line, rule) {
  const results = [];
  for (const cand of extractCandidates(line)) {
    const h = shannonEntropy(cand);
    if (h >= ENTROPY_THRESHOLD && charClasses(cand) >= 3) {
      results.push({ candidate: cand, entropy: Math.round(h * 100) / 100 });
    }
  }
  return results;
}

/**
 * Scan files against rules, line by line. Pure function: no DOM, no storage.
 * @param {Array<{name: string, content: string}>} files
 * @param {Array<object>} rules - Active rule definitions from rules.js.
 * @param {{redact?: boolean}} [options] - redact defaults to true.
 * @returns {Array<object>} Findings: {rule, severity, file, line, snippet, why, fix, entropy?}.
 */
function scanCode(files, rules, options) {
  options = options || {};
  const redact = options.redact !== false;
  const findings = [];
  for (const file of files) {
    const lines = String(file.content || "").split(/\r?\n/);
    lines.forEach((line, idx) => {
      const lineFindings = [];
      for (const rule of rules) {
        if (rule.id === "high-entropy-string") continue; // handled below
        let re;
        try { re = new RegExp(rule.pattern, "i"); } catch (e) { continue; }
        const m = line.match(re);
        if (!m) continue;
        if (rule.id === "generic-secret" && PLACEHOLDER.test(line)) continue;
        lineFindings.push({
          ruleId: rule.id, rule: rule.name, severity: rule.severity,
          file: file.name || "untitled", line: idx + 1,
          snippet: redact ? redactSnippet(line) : line.trim().slice(0, 180),
          why: rule.why, fix: rule.fix
        });
      }
      // Entropy pass: skip lines already flagged as a known-format secret
      // so one leaked key produces one clear finding, not two.
      const entropyRule = rules.find((r) => r.id === "high-entropy-string");
      const alreadySecret = lineFindings.some((f) => f.severity === "critical" || f.ruleId === "generic-secret");
      if (entropyRule && !alreadySecret) {
        for (const hit of entropyFindingsForLine(line, entropyRule)) {
          lineFindings.push({
            ruleId: entropyRule.id, rule: entropyRule.name, severity: entropyRule.severity,
            file: file.name || "untitled", line: idx + 1, entropy: hit.entropy,
            snippet: redact ? redactSnippet(line).replace(hit.candidate, hit.candidate.slice(0, 4) + "••••••••") : line.trim().slice(0, 180),
            why: "This string has Shannon entropy " + hit.entropy + " bits/char (threshold " + ENTROPY_THRESHOLD +
              "), which looks random like a generated secret rather than human-written text. " + entropyRule.why,
            fix: entropyRule.fix
          });
        }
      }
      findings.push.apply(findings, lineFindings);
    });
  }
  const order = { critical: 0, high: 1, medium: 2, low: 3 };
  findings.sort((a, b) => order[a.severity] - order[b.severity] || a.file.localeCompare(b.file) || a.line - b.line);
  return findings;
}

/**
 * Tally findings per severity.
 * @param {Array<{severity: string}>} findings
 * @returns {{critical: number, high: number, medium: number, low: number, total: number}}
 */
function severityCounts(findings) {
  const c = { critical: 0, high: 0, medium: 0, low: 0, total: findings.length };
  findings.forEach((f) => { if (c[f.severity] !== undefined) c[f.severity]++; });
  return c;
}

/**
 * Compare a .gitignore against the recommended protective entries.
 * @param {string} text - Current .gitignore contents.
 * @param {string[]} recommended - Entries that should be present.
 * @returns {{missing: string[], improved: string}} Missing entries and a fixed file.
 */
function checkGitignore(text, recommended) {
  const RECOMMENDED_GITIGNORE = recommended || (typeof globalThis!=="undefined" && globalThis.CG && globalThis.CG.RECOMMENDED_GITIGNORE) || [];
  const present = new Set(String(text || "").split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#")));
  const missing = RECOMMENDED_GITIGNORE.filter((entry) => {
    if (present.has(entry)) return false;
    // Accept close variants, e.g. "node_modules" for "node_modules/", ".env*" covers ".env"
    for (const p of present) {
      if (p.replace(/\/$/, "") === entry.replace(/\/$/, "")) return false;
      if (entry === ".env" && (p === ".env*" || p === "*.env")) return false;
    }
    return true;
  });
  const improved = (String(text || "").trim() ? String(text).trim() + "\n\n# Added by CodeGuard\n" : "# Generated by CodeGuard\n") + missing.join("\n") + "\n";
  return { present: Array.from(present), missing, improved };
}

/**
 * Flag risky version patterns in a parsed package.json.
 * Version-pattern heuristics only — no CVE data.
 * @param {object} pkg - Parsed package.json.
 * @returns {Array<{name: string, version: string, group: string, flags: string[]}>}
 */
function analyseDeps(pkg) {
  const groups = [["dependencies", pkg.dependencies], ["devDependencies", pkg.devDependencies]];
  const rows = [];
  for (const [group, deps] of groups) {
    if (!deps || typeof deps !== "object") continue;
    for (const name of Object.keys(deps)) {
      const version = String(deps[name]);
      const flags = [];
      if (version === "*" || version === "x" || version === "latest") flags.push("Wildcard/latest version — installs can change or break without warning. Pin a version.");
      if (/^(git\+|https?:|github:)/.test(version)) flags.push("Installed from a URL/git source — verify the source is trusted and pinned to a commit.");
      const major = version.replace(/^[\^~>=<\s]*/, "").split(".")[0];
      if (/^\d+$/.test(major) && Number(major) === 0) flags.push("Pre-1.0 version (0.x) — APIs may change in minor releases; review changelog before upgrading.");
      if (/^\d+$/.test(major) && Number(major) >= 1 && /^\^?0/.test(version) === false && Number(major) < 1) flags.push("Very old major version heuristic.");
      rows.push({ name, version, group, flags });
    }
  }
  rows.sort((a, b) => b.flags.length - a.flags.length || a.name.localeCompare(b.name));
  return rows;
}


  g.CG = g.CG || {}; Object.assign(g.CG, { scanCode, severityCounts, checkGitignore, analyseDeps, redactSnippet, shannonEntropy, extractCandidates, ENTROPY_THRESHOLD });
  if (typeof module !== "undefined" && module.exports) module.exports = { scanCode, severityCounts, checkGitignore, analyseDeps, redactSnippet, shannonEntropy, extractCandidates, ENTROPY_THRESHOLD, ENTROPY_MIN_LENGTH };
})(typeof globalThis !== "undefined" ? globalThis : this);
