# CodeGuard — DESIGN.md

Design system for the CodeGuard landing page and app shell. Written so any
future contributor (human or AI agent) can extend the page without breaking
its identity. Source of truth for tokens: `assets/css/styles.css` (`:root`).

## 1. Identity in one line

A black security checkpoint with a single red laser: cinematic, honest,
developer-grade. If a change makes it look like a generic SaaS template
(purple gradient, glass cards everywhere, stock smiling team), reject it.

## 2. Colour tokens

| Token | Value | Use |
| --- | --- | --- |
| `--bg` | `#050505` | Page background. Near-black, never pure `#000` panels on it. |
| `--panel` / `--panel2` | `#0b0b0c` / `#101012` | Cards, HUD, bento tiles. |
| `--inset` | `#070708` | Inputs, code blocks, marquee. |
| `--ink` | `#f4f2ec` | Primary text (warm off-white, not blue-white). |
| `--muted` / `--faint` | `#a7a49b` / `#6d6b64` | Secondary text / labels. Keep body text at `--muted` or brighter for contrast. |
| `--red` | `#ff2b2b` | The laser. Primary buttons, severity-critical, accents. One red only — do not add a second brand hue. |
| `--red-ink` | `#ff4d4d` | Red text on black (contrast-safe variant). |
| `--amber` | `#e0a63c` | Warnings, medium severity, "demo/fake" labels. |
| `--ok` | `#8fd07a` | Pass / clean states only. |

Rules: red is a signal, not decoration — if everything is red, nothing is
critical. Severity colours are fixed: critical red, high `#e06a35`,
medium amber, low muted.

## 3. Typography

- Display: **Space Grotesk** 700, uppercase, tight leading (0.96–1.05),
  slight negative tracking. Hero `clamp(3.1rem, 8.4vw, 6.9rem)`.
- Body: **Inter** 400/500/600, 16px, line-height 1.65.
- Labels/code: **JetBrains Mono**, uppercase micro-labels at 0.64–0.74rem
  with 0.14–0.28em letter-spacing; code at 0.82–0.9rem.
- Eyebrows always pair a mono label with a 34px red rule (`::before`).

## 4. Layout

- Max content width 1400px, side padding `--pad: clamp(1.25rem, 5vw, 4.5rem)`.
- Bands breathe: 120px vertical padding desktop, 80px mobile.
- Landing order: spotlight hero → marquee → honest numbers → bento →
  showcase rows → method steps → live overview dashboard → footer.
- Bento grid: 4 columns desktop (peep tile spans 2×2, wide tiles span 2),
  2 columns ≤1080px, 1 column ≤640px. Tiles: 20px radius, 1px `--line`
  border, hover lift −5px + red radial wash.
- App modules (scanner, report, rules…) are views in the same page; inner
  page titles reuse the display style with a red full stop.

## 5. Signature patterns (original implementations)

Inspired by patterns popularised by Aceternity UI, Magic UI and React Bits
(found via the "21 Sites That Make AI Apps Look Pro" guide). **No component
code was copied** — each pattern is hand-written vanilla CSS/JS here:

- **Spotlight hero** — `.hero-spotlight` radial red glow following the
  pointer via `--mx/--my` CSS variables (fine pointers only).
- **Animated text** — rotating threat word (`#threat-rotator`) with a mono
  caret, plus a slow shine gradient clipped to the word "leak" (solid red
  fallback where `background-clip:text` is unsupported).
- **Border beam** — `.border-beam` conic-gradient segment travelling the
  border via an `@property --beam-angle` animation; degrades to a static
  faint beam without `@property` support.
- **Bento grid** — see Layout. One tile carries the illustration, one the
  entropy bars, one redaction, one the CLI, one a border-beam CTA.
- **Laser sweep** — the original 2px red line scanning the hero, HUD and
  file blocks while a scan runs. This is the brand motion; keep it.
- **Magnetic buttons** — subtle pointer attraction on fine pointers.

## 6. Motion

- Library: **Anime.js 3.2.2** via cdnjs CDN (`assets/js/motion.js`).
  Used for: hero line stagger with spring easing, bento stagger-in,
  count-up numbers, entropy-bar fill, rotator swap, button press spring.
- **Fallback is mandatory:** if the CDN is blocked, `motion.js` detects the
  missing `window.anime` and uses IntersectionObserver + CSS transitions
  (`.motion-pre` → `.motion-in`). Content is never left hidden — a 3.5s
  safety pass force-reveals anything still at opacity 0.
- **Reduced motion:** `prefers-reduced-motion` disables Anime.js entirely,
  stops the laser/beam/shine/caret animations, shows final counter values,
  and keeps the rotator word static.
- Easing: `--ease: cubic-bezier(.22,1,.36,1)` for CSS; Anime.js springs
  `spring(1, 72–120, 11–16, 0)` for entrances/presses. Nothing bounces
  cartoonishly; springs settle fast.
- Scanning logic must never depend on motion code. `motion.js` is purely
  decorative and loads after the app scripts.

## 7. Illustration & imagery

- **Open Peeps** character (hand-drawn, by Pablo Stanley) in the bento
  tile: CC0 1.0 public domain, generated via DiceBear's Open Peeps style,
  clothing recoloured from teal to CodeGuard red `#ff2b2b`, presented on an
  off-white card rotated 1.6° (straightens on hover). Attribution is shown
  under the tile and in the footer even though CC0 does not require it.
  File: `assets/illustrations/open-peep.svg` (licence metadata retained
  inside the SVG).
- Hero photo: Unsplash (dark security operations), grayscale-leaning filter
  under a black gradient. It is atmosphere, never evidence.
- No other stock imagery. Product truth is shown as HUD/code panels with
  clearly labelled fake secrets.

## 8. Components

- Buttons: pill radius. Primary = solid red, white text, red glow shadow.
  Ghost = transparent, 1px `--line-strong` border. Press scale 0.97.
- Cards/HUD/findings: 14–16px radius, 1px `--line`, hover border brightens
  and lifts 3–6px. Findings carry a mono "FINDING 01" counter and a
  severity-coloured left edge.
- Inputs: `--inset` background, mono font, red caret, red focus border.
- Focus: 2px red `:focus-visible` outline everywhere. Skip link present.
- Status toast: fixed bottom-centre, mono, red left edge, `aria-live`.

## 9. Honesty rules (design-level)

- Numbers on the page must be real (15 rules, 8 modules, 18 JS + 13 Python
  tests, 0 bytes uploaded). Count-ups animate to the true value already in
  the markup.
- Sample secrets are always labelled fake/demo and shown redacted.
- Scope limits (pattern matching, no CVE database, not a full audit) stay
  visible on the landing page, not buried in docs.

## 10. Inspiration references (from the 21-sites guide)

Motion / Anime.js (animation), Aceternity UI + Magic UI + React Bits
(component patterns), Open Peeps / unDraw / 3dicons (illustration),
getdesign.md + Refero Styles + awesome-design-md (this file's format),
Land-book / Httpster / Mobbin (landing-page quality bar). Check each
site's licence before reusing any asset in a paid product.
