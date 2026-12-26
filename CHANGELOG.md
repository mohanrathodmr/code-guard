# Changelog

## [Unreleased]
### Added
- Entropy-based secret detection (Shannon entropy ≥ 4.5 bits/char) with
  entropy value in findings, `docs/METHOD.md`, `docs/RESEARCH.md`, and
  6 additional unit tests.

## [1.0.0] - 2026-12-26
### Added
- 8 modules: Dashboard, Code Scanner, Sample Vulnerable Code,
  .gitignore Checker, Dependency Risk, Findings Report, Rules Library,
  History & Settings.
- 14 built-in rules (AWS/GitHub/OpenAI-style keys, private keys, generic
  secrets, eval, SQL/shell concatenation, unsafe deserialization,
  innerHTML, document.write, weak hashes, http URLs).
- Multi-file scanning with line numbers, severity, why + fix, redaction.
- Custom regex rules, rule toggles, debounced search, MD/JSON export, print.
- Modular assets (`assets/js/{app,store,utils,charts,scanner,rules}.js`),
  12 Node unit tests, GitHub Actions CI, PWA manifest.
