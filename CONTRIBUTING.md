# Contributing to CodeGuard

Thanks for helping make pre-push security checks easier for everyone.

## Setup
No build step. Clone the repo and open `index.html`, or run
`python3 -m http.server 8000`.

## Before you open a PR
1. Syntax-check: `for f in assets/js/*.js tests/*.js; do node --check "$f"; done`
2. Run tests: `node --test tests/*.test.js` — all must pass.
3. New or changed scanner rules **must** include a unit test (positive and,
   where relevant, a false-positive guard test).
4. Keep it dependency-free and CDN-free; privacy (browser-local) is a feature.
5. Never commit real secrets — test fixtures use obviously fake values only.

## Adding a rule
Add it to `RULES` in `assets/js/rules.js` with `id`, `name`, `severity`,
`pattern`, `why`, `fix`; document it in `docs/RULES.md`; add tests.

## Commits & PRs
Small, focused PRs with a clear description. Link related issues.
