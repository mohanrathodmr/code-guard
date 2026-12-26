# Method: Entropy-Based Secret Detection

Pattern rules catch secrets in *known* formats (AWS, GitHub, OpenAI-style…).
They miss secrets in unknown or internal formats. CodeGuard therefore adds a
second, format-agnostic signal: **Shannon entropy**.

## The idea

Shannon entropy measures how unpredictable a string is, in bits per character:

```
H = - Σ p(c) · log2 p(c)        over each distinct character c
```

- `"aaaaaaaaaaaaaaaaaaaa"` → **0.00** bits/char (fully predictable)
- `"passwordpassword123"` → **3.20** (human-chosen, repetitive)
- `"xK9mQ2vLp7RtYw4ZbN8sHd3Fg6Jc"` → **4.81** (looks machine-generated)

Human-written text and repeated patterns score low. Randomly generated
secrets (base62/base64 tokens) score high because nearly every character is
a surprise. This is the same family of technique used by established secret
scanners as a complement to regex rules.

## CodeGuard's exact rule

A candidate string is flagged as `high-entropy-string` (severity: high) when
**all** of these hold:

| Condition | Value | Why |
| --- | --- | --- |
| Length | ≥ 20 characters | Short strings can't carry enough entropy to judge |
| Shannon entropy | **≥ 4.5 bits/char** | Above typical English/hex text, below random base62 (~5.9 max) |
| Character classes | ≥ 3 of lower / upper / digit / symbol | Excludes long lowercase words and pure hex digests |
| Not a UUID, URL or placeholder | — | Common harmless high-entropy shapes |

Candidates are quoted strings and long bare tokens. Lines already flagged as
a known-format secret are skipped by the entropy pass, so one leaked key
produces one clear finding. The finding shows the measured entropy value and
a redacted snippet.

## False positives — read this before panicking

High entropy means "looks random", not "is a secret". Expect flags on:

- content hashes, cache keys, build IDs, etags;
- test fixtures and snapshot data;
- minified/obfuscated code chunks;
- encoded public data (e.g. base64 images — usually excluded by length/line
  shape, but short ones can flag).

Guidance: if you recognise the value and it grants no access, ignore the
finding (or disable the rule in the Rules Library). If you don't recognise
it, treat it as a secret: rotate first, investigate second.

## Limitations

- Entropy is computed per line on candidate strings; a secret split across
  lines or built by concatenation is missed.
- Hex-encoded secrets cap at 4.0 bits/char and are **not** caught by the 4.5
  threshold — pattern rules must cover those formats.
- A deliberately low-entropy password (`Summer2026!`) will not flag here;
  the `generic-secret` pattern rule is the safety net for those.
- Threshold 4.5 is a documented trade-off, not a law of nature: lower means
  more noise, higher means more misses. It is unit-tested in
  `tests/scanner.test.js`.
