# Shiritori — Design Doc

Status: living document. Update it when a decision changes, *then* change the code.
For architecture, deploy steps, and the data files, see `README.md` — this doc
does not repeat them. This doc covers the *why* and the *what's done*.

---

## Goals

- An async English word-chain game ESL students can play on their own phones.
- A shared school leaderboard that creates light competition.
- Deployable as a static site with zero build step and free hosting.

## Non-Goals (what we are deliberately NOT building)

> The point of this list is scope control. If a request falls here, it's a "no"
> until this doc is changed on purpose.

- **No accounts / auth.** Name entry only.
- **No real-time multiplayer.** Play is per-device and async; the leaderboard is
  the only shared state.
- **No cheat-proof scoring.** A determined student can POST a fake score. Accepted
  tradeoff for a classroom (see README note).
- **No framework / build step.** Stays plain HTML/CSS/JS, runnable from a
  double-click.
- **No native mobile app.** Web only (but must work well on a phone browser).
- **No graded-vocab targeting in v1.** Generic dictionary for now — see ADR-001.

## Functional requirements (each line is a future test)

Each of these should become a unit test against the rules in `game.js`:

1. **Chain rule** — a word must start with the last letter of the previous word.
2. **Length** — words under 3 letters are rejected.
3. **No repeats** — a word already played this round is rejected.
4. **Dictionary** — the word must exist in `words.js`; correctly-spelled words
   pass regardless of frequency.
5. **Lives** — 3 invalid submissions ends the game.
6. **Timer** — a round lasts 3 minutes.
7. **Scoring** — each valid word = 1 point.
8. **Blocklist** — blocked words are never the starting word, never suggested,
   and (with `BLOCK_ENABLED = true`) not accepted.
9. **Typo help** — on an invalid word, suggest the closest *common* word
   (ranked via `freq.js`).
10. **Starting word** — the opening word is approachable (drawn from the
    frequency list) and never a blocked word.
11. **Theme persistence** — the selected skin (Pixel / Ghibli) is remembered
    across sessions (localStorage). See ADR-003.

## Non-functional requirements

- Works on school Chromebooks and phone browsers.
- Runs from a double-click (all data bundled).
- Free-tier hosting (GitHub Pages → Supabase free tier).
- No PII stored beyond a chosen display name (cap 16 chars).
- **Primary target: school Chromebooks** (laptop form factor) — the 3-column
  layout is designed for that. The single-column collapse also covers phones,
  but phones are a **secondary**, student's-own-device case (no phones at
  school), so mobile polish is lower priority. No horizontal scroll. See ADR-004.

---

## Decisions (ADRs)

Short record of *why* a fork went the way it did, so it isn't re-litigated.
Format: Context / Options / Decision / Consequences.

### ADR-001 — Dictionary: generic word list for v1

- **Context:** Graded ESL vocab (e.g. Oxford 3000/5000) has more pedagogical
  value; a generic list (`words_alpha`, ~370k) has far better coverage and zero
  curation effort.
- **Options:** (a) graded list now, (b) generic now + graded later.
- **Decision:** Generic `words_alpha` for v1.
- **Consequences:** Less vocabulary targeting; some obscure words accepted.
  Reversible — regenerate `words.js` as a graded list (swap path in README,
  "Data files"). `freq.js` already biases *suggestions* and *starting words*
  toward common words, which softens this.

### ADR-002 — Leaderboard backend: Supabase (phase 3)  *(rationale TODO)*

- **Context:** Need shared, persistent scores on a free tier. Firebase and
  Supabase both qualify.
- **Decision:** Supabase (concrete steps already in README).
- **Consequences / rationale:** _Brandon to fill in — why Supabase over Firebase?
  Writing this down is the learning rep._

### ADR-003 — Two skins via CSS custom properties + a body-class toggle

- **Context:** #3 resolved to offering **two user-switchable themes** — *Pixel*
  (arcade) and *Ghibli* (forest) — over one shared layout, rather than picking a
  single look. Need a theming mechanism that keeps the **no-build** non-goal.
- **Options:** (a) two separate stylesheets swapped via `<link>`; (b) a CSS
  preprocessor / build that generates per-theme files; (c) CSS **custom
  properties** keyed off a `body` class, switched at runtime.
- **Decision:** (c). All theme tokens are CSS variables defined under
  `body.pixel` / `body.ghibli`; ~4 lines of JS swap the class and persist the
  choice in `localStorage`. One stylesheet, no build.
- **Consequences:** Most differences are variable-driven; the genuinely
  structural ones (pixel hard edges vs. Ghibli rounded, the two fun-zones,
  display fonts) are theme-scoped rules. A third theme later = one more token
  block + a few scoped overrides. Preserves the double-click / no-build
  property. Slightly larger single stylesheet. Spike:
  `theme-previews/11-themed-toggle.html`.

### ADR-004 — Wide 3-column play layout, collapsing to one column

- **Context:** On a laptop the single-column play wastes the space either side.
  The redesign adds a **word-chain tracker** (left) and the **live scoreboard**
  (right) flanking the play area, plus a fun-zone below it.
- **Options:** (a) keep single column; (b) 3 columns on wide screens, stacking
  to one column on small screens.
- **Decision:** (b). Deploy target is personal computers, so the wide layout is
  the primary form; it **must** collapse to a single stacked column on phones /
  small Chromebooks.
- **Consequences:** Uses laptop space well; adds a media-query breakpoint and
  must be tested at small widths (nothing clipped, no horizontal scroll). The
  play area stays usable standalone if the rails are hidden.

---

## Milestones

- **M1 — Rules engine** ✅ done (in `game.js`)
  - ✅ **Tested.** `test.html` covers all 10 functional requirements above
    (double-click to run — no build step; pass/fail shows in the page + title).
    Tests load the real `game.js` unmodified against a hidden mirror of the DOM,
    so they exercise the shipped code, not a copy.
- **M2 — Single-device UI + local leaderboard** ✅ done (`index.html`,
  localStorage via `leaderboard.js`)
- **M3 — Shared leaderboard (Supabase)** ⏳ pending — only `leaderboard.js`
  changes (README, phase 3)
- **M4 — Deploy to GitHub Pages** ⏳ pending — **target 2026-07-03** (before the
  mid-July break, for the in-school trial)

### Redesign scope (ships within M4)

The dual-theme arcade redesign (issues #1, #2, #3 + the new layout / word-tracker
/ fun-zone / red-flash-bug issues). To protect the Jul 3 trial it ships as an
**MVP cut** — correct and themed, but with polish deferred:

**In for the trial (static-but-correct):**
- Two themes (Pixel, Ghibli) + user toggle, choice persisted (ADR-003).
- 3-column play layout, collapsing to one column on small screens (ADR-004).
- Word-chain tracker (from the current round).
- Scoreboard: top-3 pinned + embellished; player climbs from 0.
- Fun-zone: ambient only (no score reactivity).
- Game Over screen, themed (#1).
- Fix the input-flashes-red bug.

**Fast-follow (post-deploy, explicitly deferred — do NOT let these gate Jul 3):**
- Fun-zone score reactivity (ship advances / spirit reacts on a point).
- Full live climb vs *shared* scores — depends on M3 (Supabase); until then the
  climb chases the device's saved scores.
- Visual polish, incl. any word-entry emphasis (kept modest for now).
