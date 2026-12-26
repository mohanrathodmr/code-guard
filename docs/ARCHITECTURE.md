# CodeGuard Architecture

CodeGuard is a zero-dependency, browser-local security scanner. There is no
backend, no build step and no CDN: open `index.html` and it works, including
from `file://`.

```mermaid
flowchart TD
    UI[index.html - 8 module views] --> APP[assets/js/app.js - UI wiring]
    APP --> SCAN[assets/js/scanner.js - pure scan logic]
    APP --> RULES[assets/js/rules.js - rule definitions + sample]
    APP --> STORE[assets/js/store.js - localStorage]
    APP --> CHARTS[assets/js/charts.js - canvas charts]
    APP --> UTILS[assets/js/utils.js - DOM helpers, debounce]
    SCAN -. unit tested by .-> TESTS[tests/scanner.test.js - node:test]
    RULES -. imported by .-> TESTS
    STORE --> LS[(localStorage: redacted findings metadata only)]
```

## Design decisions

- **Classic scripts, one global namespace (`window.CG`)** instead of ES modules,
  so the app also runs from `file://` where module CORS rules would block it.
- **Pure logic separated from DOM**: `scanner.js` and `rules.js` have no DOM
  access and export via `module.exports` under Node, which is what makes the
  unit tests possible without a browser or a test framework dependency.
- **Privacy boundary**: pasted code exists only in page memory. `store.js`
  persists scan metadata (date, file names, severity counts, redacted
  findings), settings and custom rules — never source code.
- **Redaction at scan time**: secret values are masked inside `scanCode`
  before findings reach the UI, history or exports (toggleable in Settings).
- **No AI claim**: detection is transparent regular expressions listed in
  [RULES.md](RULES.md), each toggleable in the Rules Library.

## Data flow for a scan

1. User pastes one or more files in the Scanner module.
2. `app.js` collects `{name, content}` pairs and calls `scanCode(files, activeRules)`.
3. `scanner.js` tests every line against every active rule, skips placeholder
   secrets, redacts snippets, and sorts by severity.
4. Findings render in the Scanner and Findings Report; metadata is saved via
   `store.js`; Dashboard aggregates severity counts into a canvas chart.
