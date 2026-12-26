# CodeGuard — Repo Security Scanner

[![CI](https://github.com/mohanrathodmr/code-guard/actions/workflows/ci.yml/badge.svg)](https://github.com/mohanrathodmr/code-guard/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-amber.svg)](LICENSE)
[![No build step](https://img.shields.io/badge/build-none-brightgreen.svg)](#tech-stack)
[![Runs locally](https://img.shields.io/badge/privacy-browser--local-blue.svg)](#privacy)

Scan code for leaked secrets and dangerous patterns **before you push** —
entirely in your browser. Your code never leaves your device.

**Live demo:** https://code-guard-scorpion21.vercel.app/

> Screenshots: not added yet. Rather than fake a screenshot, open the demo or
> `index.html` and use **Sample Vulnerable Code → Load sample & scan** to see
> real findings in seconds. (Maintainer TODO: add real screenshots here.)

## Features

| Module | What it does |
| --- | --- |
| Dashboard | Scan count, findings by severity chart, recent scans |
| Code Scanner | Multi-file paste, 15 rules (patterns + entropy), line numbers, severity, why + fix per finding |
| Sample Vulnerable Code | Clearly labelled fake secrets to test the scanner safely |
| .gitignore Checker | Finds missing protective entries, generates an improved file |
| Dependency Risk | package.json review: wildcards, `latest`, git/http sources, pre-1.0 |
| Findings Report | Severity filter + debounced search, export Markdown/JSON, print |
| Rules Library | View/toggle every regex rule, add custom regex rules |
| History & Settings | Redacted scan history, export/import JSON, wipe data |

## How it works

```mermaid
flowchart LR
    A[Paste code] --> B[scanCode: line x rule regex]
    B --> C[Redact secret values]
    C --> D[Findings: severity, line, fix]
    D --> E[Report export MD/JSON]
    D --> F[localStorage metadata only]
```

Detection combines **transparent regex rules** ([`docs/RULES.md`](docs/RULES.md))
with **Shannon-entropy analysis** for unknown-format secrets
([`docs/METHOD.md`](docs/METHOD.md); background in [`docs/RESEARCH.md`](docs/RESEARCH.md)).
No AI claim.

## Privacy

- No backend, no analytics. The page loads fonts (Google Fonts), one hero
  photo (Unsplash) and the Anime.js motion library (cdnjs CDN, decorative
  only, with a no-library fallback); scanning itself makes zero network
  calls and works with all of those blocked.
- Pasted code lives only in page memory; history stores redacted findings
  metadata, never source code.
- Secret values are masked in findings and exports by default.

## Install / Run

No install and no build step:

```bash
git clone https://github.com/mohanrathodmr/code-guard.git
cd code-guard
# open index.html in any modern browser, or serve it:
python3 -m http.server 8000   # then visit http://localhost:8000
```

## Usage

1. Open **Code Scanner**, paste one or more files (name each file).
2. Click **Run security scan**; fix critical/high findings first.
3. Export the report from **Findings Report** for your team.
4. Run the **.gitignore Checker** and **Dependency Risk** before every release.

## CLI (Python, for CI)

The same 15 rules as a standard-library-only Python scanner — no pip
installs, nothing uploaded:

```bash
./install.sh                                  # installs to ~/.local/bin/codeguard
codeguard src/                                # scan a tree, redacted findings
codeguard . --fail-on critical                # exit 1 only on criticals
codeguard . --format json > findings.json     # machine-readable report
python3 cli/codeguard.py app.js               # or run it without installing
```

Exit codes: `0` clean at/above `--fail-on` (default `high`), `1` findings,
`2` usage/IO error — drop it straight into any CI pipeline. A `Dockerfile`
serves the web app or runs the CLI (`docker build -t codeguard .`), and
`sql/findings_schema.sql` is an optional schema if you want to store CI
scan history (the app and CLI need no database).

## Tests

```bash
node --test tests/*.test.js            # 18 JS unit tests, zero dependencies
python3 -m unittest discover -s cli    # 13 CLI unit tests, stdlib only
```

CI (`.github/workflows/ci.yml`) syntax-checks every JS file, runs both test
suites, and runs CodeGuard on its own source (`--fail-on high`) on each
push and pull request.

## Tech stack

- **Web:** vanilla HTML/CSS/JavaScript, modular classic scripts
  (`assets/js/{app,store,utils,charts,scanner,rules,motion}.js`, JSDoc on
  the scanner core), canvas charts, localStorage, PWA manifest. Fonts:
  Space Grotesk / Inter / JetBrains Mono. Motion: Anime.js (MIT) via CDN
  for staggered spring reveals, with an IntersectionObserver/CSS fallback
  and full `prefers-reduced-motion` support — scanning never depends on
  it. Design system, pattern credits and illustration licence:
  [`DESIGN.md`](DESIGN.md) (Open Peeps illustration by Pablo Stanley,
  CC0 1.0 via DiceBear, recoloured). Accessibility: skip link, ARIA
  labels/live status, visible focus, keyboard operation, reduced-motion
  and print styles.
- **CLI:** Python 3.10+ standard library only (`cli/codeguard.py`),
  `install.sh` (POSIX sh), `Dockerfile` (python:3.12-alpine, non-root).
- **CI:** GitHub Actions YAML. **SQL:** optional findings schema.
- No backend, no analytics, no build step. The only runtime CDN script is
  Anime.js for decorative motion (optional; page works without it).

## Limitations (honest)

- Pattern matching only: false positives and false negatives both happen.
  Line-based rules cannot follow data flow across lines or files.
- Not a substitute for a full security audit, SAST tool, or `npm audit`
  (dependency check is version-pattern heuristics, **not** CVE data).
- If a real secret was ever committed, rotating it matters more than
  deleting the line — git history keeps it.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). New rules need a test in
`tests/scanner.test.js`. Please follow the
[Code of Conduct](CODE_OF_CONDUCT.md). Security issues: see
[SECURITY.md](SECURITY.md).

## Maintainer

**Mohan Rathod** — [@mohanrathodmr](https://github.com/mohanrathodmr)

## License

[MIT](LICENSE) © 2026 Mohan Rathod
