# CodeGuard Rules

Every rule is a case-insensitive regular expression applied line by line.
Rules can be toggled in the Rules Library, and users can add custom regex rules.

| ID | Severity | Detects |
| --- | --- | --- |
| `aws-key` | critical | AWS access key IDs (`AKIA` + 16 chars) |
| `github-token` | critical | GitHub tokens (`ghp_…`, `github_pat_…`) |
| `openai-key` | critical | OpenAI-style API keys (`sk-…`, `sk-proj-…`) |
| `private-key` | critical | PEM private key headers |
| `generic-secret` | high | `password/secret/api_key/token = "…"` assignments (placeholders and env lookups excluded) |
| `eval` | high | `eval(` calls |
| `sql-concat` | high | SQL statements built with `+` or template interpolation |
| `shell-concat` | high | Shell commands built by concatenation |
| `unsafe-deser` | high | `pickle.loads`, unsafe `yaml.load`, `unserialize`, Java deserialization |
| `innerhtml` | medium | `innerHTML` assignments |
| `dangerous-html` | medium | React `dangerouslySetInnerHTML` |
| `document-write` | medium | `document.write()` |
| `weak-hash` | low | MD5 / SHA1 usage |
| `high-entropy-string` | high | Random-looking strings: Shannon entropy ≥ 4.5 bits/char (see [METHOD.md](METHOD.md)) |
| `http-url` | low | Plain `http://` URLs (localhost excluded) |

## Known false-positive / false-negative behaviour

- Line-based matching cannot follow variables across lines or files.
- A string that merely *looks* like a key (docs, fixtures) will be flagged;
  that is intentional — verify and rotate if unsure.
- Obfuscated or split secrets (`"AKIA" + rest`) will be missed.
- `generic-secret` ignores obvious placeholders (`your-…`, `example`, `xxx`)
  and environment lookups, which trades a little recall for much less noise.
