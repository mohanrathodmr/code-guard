# Security Policy

## Reporting a vulnerability
Please do not open a public issue for security problems. Contact the
maintainer privately via GitHub (@mohanrathodmr) with steps to reproduce.

## Scope notes
- CodeGuard runs fully in the browser; it has no server and stores only
  redacted findings metadata in localStorage.
- A scanner false negative is a bug worth reporting, but please include a
  minimal **fake** example — never paste a real secret into an issue.
- If you find a real leaked secret in any repo, rotate/revoke it first;
  deleting the line does not remove it from git history.
