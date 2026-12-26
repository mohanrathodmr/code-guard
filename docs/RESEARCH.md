# Research Notes: Why a Browser-Local Secret Scanner?

## The pain

Leaked credentials in git repositories are a well-known, recurring cause of
account compromise and cloud-bill abuse. The typical story is not malice —
it is a student or indie developer hardcoding a key "just for testing",
pushing to a public repo for a portfolio or assignment, and forgetting it.
Bots scan public pushes continuously, so the window between push and abuse
can be very short. (This file deliberately avoids invented statistics;
the mechanism above is the documented, widely reported one.)

The fix is boring and known: environment variables, `.gitignore`, secret
scanning before push, and immediate rotation when a leak happens.

## Existing tools — and the honest gap

Established scanners such as **gitleaks** and **TruffleHog** are far more
powerful than CodeGuard: they scan full git history, verify many credential
types against live APIs, and integrate with CI. If you can install tools and
run them in your pipeline, you should — CodeGuard is not a replacement.

The gap CodeGuard targets is different:

| | gitleaks / TruffleHog | CodeGuard |
| --- | --- | --- |
| Install | Binary / package / CI setup | None — open a web page |
| Where code goes | Local CLI or CI runner | Browser tab only, nothing uploaded |
| Learning curve | CLI flags, config files | Paste code, read plain-English fixes |
| History scanning | Yes, deep | No — pasted code only |
| Credential verification | Yes (TruffleHog) | No |
| Best for | Teams, CI, audits | Students, beginners, quick pre-push check, classroom demos |

For a first-generation student on a shared computer, or a beginner who has
never used a terminal, "install a Go binary and configure pre-commit hooks"
is a real barrier; "paste your file here before pushing" is not. CodeGuard
also teaches while it scans: every finding explains *why* it matters and
*how* to fix it, and the entropy method is documented in
[METHOD.md](METHOD.md) instead of being a black box.

## Design consequences

- **Browser-local only** is a trust feature: users paste exactly the code
  they are worried about, so it must never leave the device.
- **Transparent rules** over a model: beginners can read, toggle and extend
  the regexes, and there is no "AI said so" claim to hide behind.
- **Honest limits** in the README: pattern + entropy scanning reduces risk;
  it does not certify a repo as safe.
