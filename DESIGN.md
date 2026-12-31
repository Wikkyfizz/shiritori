# Shiritori — Design Doc

Status: living document. Update it when a decision changes, *then* change the code.
For architecture, deploy steps, and the data files, see `README.md` — this doc
does not repeat them. This doc covers the *why* and the *what's done*.

**Where it stands:** live since 2026-06-29 at https://wikkyfizz.github.io/shiritori/.
The rules, the interface and a per-device leaderboard are done. The shared school
leaderboard is not built.

---

## Goals

- An async English word-chain game ESL students can play on school
  Chromebooks or their own phones.
- A shared school leaderboard that creates light competition. *(Not built yet;
  scores are per device. See ADR-002.)*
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

Requirements 1–10 are each tested in `test.html` against the real `game.js`:

1. **Chain rule** — a word must start with the last letter of the previous word.
2. **Length** — words under 3 letters are rejected.
3. **No repeats** — a word already played this round is rejected.
4. **Dictionary** — the word must exist in `words.js`; correctly-spelled words
   pass regardless of frequency.
5. **Lives** — 3 invalid submissions ends the game.
6. **Timer** — a round lasts 3 minutes.
7. **Scoring** — each valid word = 1 point.
8. **Blocklist** — blocked words are never the starting word, never suggested,
   and (with `BLOCK_ENABLED = true`) not accepted. The player is told the word
   isn't allowed and keeps the life, because it may be a real English word.
9. **Typo help** — on an invalid word, suggest the closest *common* word
   (ranked via `freq.js`).
10. **Starting letter** — the round opens on a single approachable letter (the
    first letter of a common pooled word, so easy words exist); no seed word is
    shown and the chain starts empty.
11. ~~**Theme persistence**~~ — **retired.** The Pixel/Ghibli toggle was dropped
    for a single arcade theme; see ADR-005 (supersedes ADR-003).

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

### ADR-001 — Dictionary: generic word list for v1  *(word source replaced by ADR-006)*

- **Context:** Graded ESL vocab (e.g. Oxford 3000/5000) has more pedagogical
  value; a generic list (`words_alpha`, ~370k) has far better coverage and zero
  curation effort.
- **Options:** (a) graded list now, (b) generic now + graded later.
- **Decision:** Generic `words_alpha` for v1.
- **Consequences:** Less vocabulary targeting; some obscure words accepted.
  Reversible — regenerate `words.js` as a graded list (swap path in README,
  "Data files"). `freq.js` already biases *suggestions* and *starting words*
  toward common words, which softens this.

### ADR-002 — Leaderboard backend: Supabase, deferred past launch

- **Context:** Need shared, persistent scores on a free tier. Firebase and
  Supabase both qualify.
- **Decision:** Launch with per-device scores and leave the shared board for later.
  Supabase is the planned backend (steps in README).
- **Consequences:** The game could launch without a server or accounts, but
  classmates can't see each other's scores yet. Only `leaderboard.js` has to
  change when the shared board is added.

### ADR-003 — Two skins via CSS custom properties + a body-class toggle  *(superseded by ADR-005)*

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

### ADR-005 — Single arcade theme (supersedes ADR-003)

- **Context:** ADR-003 shipped two user-switchable skins (Pixel / Ghibli) via a
  body-class toggle. In playtest the dual theme split focus and doubled the
  styling/QA surface for no classroom benefit — the arcade look is the one that
  lands. With a Jul 3 deploy, focus beats breadth.
- **Options:** (a) keep both themes; (b) keep Ghibli, drop Pixel; (c) drop the
  toggle and ship Pixel (arcade) only.
- **Decision:** (c). Removed the toggle, the Ghibli token block + scoped rules,
  and the two-fun-zone setup. `theme.js` is no longer loaded by the game (kept
  only for `preview.html`). Stylesheet is now single-theme (no `body.pixel`
  prefix). Requirement #11 (theme persistence) is retired.
- **Consequences:** Smaller CSS, one look to QA. Ghibli is recoverable from git
  history (commit `fec8b89`) if ever wanted. The CSS-variable
  token structure stays, so re-introducing a theme later is still cheap.
- **Bundled changes this branch:** fun-zone is now a single large ASCII "co-pilot"
  face that reacts good/bad (replaces the robot/spirit, and the removed "+1"
  text — the face is the confirmation); the scoreboard is one ranked list with
  medals on 1–3 and the live "You" row merged in at its real rank (replaces the
  separate podium + climb); the round starts on a letter with an empty chain
  (req #10).

### ADR-006 — Dictionary: curated list instead of `words_alpha`

- **Context:** In testing, the ADR-001 list failed both ways. It accepted strings
  that aren't words ("aaa", "efph") and rejected everyday ones ("website",
  "blog"). Blocked words were also reported as "Not an English word", which is
  untrue for words like "suck".
- **Options:** (a) keep `words_alpha` and patch it by hand; (b) a curated
  spell-checker list; (c) a graded ESL list.
- **Decision:** (b), the English Speller Database at its "large" size, with US and
  British spelling. Names are left out, except days, months, holidays, and common
  places and nationalities, which learners meet early.
- **Consequences:** ~133k words instead of ~370k, and a file a third of the size.
  Rare but real words still pass. Most names are rejected. The blocklist now
  covers inflected forms, unblocks 15 ordinary words, and has its own message
  that costs no life.

---

## Milestones

- **M1 — Rules engine** ✅ done (in `game.js`)
  - ✅ **Tested.** `test.html` covers all 10 functional requirements above
    (double-click to run — no build step; pass/fail shows in the page + title).
    Tests load the real `game.js` unmodified against a hidden mirror of the DOM,
    so they exercise the shipped code, not a copy.
- **M2 — Single-device UI + local leaderboard** ✅ done (`index.html`,
  localStorage via `leaderboard.js`)
- **M3 — Shared leaderboard (Supabase)** ⏳ not started. Only `leaderboard.js`
  changes (README, "Leaderboard").
- **M4 — Deploy to GitHub Pages** ✅ done 2026-06-29, ahead of the 2026-07-03
  target.

### What launched, and what was cut

The arcade redesign shipped as part of M4.

**Launched:**
- One arcade theme (ADR-005).
- 3-column play layout that collapses to one column on small screens (ADR-004).
- Word-chain tracker.
- Live scoreboard: top 3 pinned, with the player climbing past this device's
  saved scores.
- Co-pilot face that reacts to good and bad moves.
- Game Over screen with the player's mistakes to review.

**Cut or deferred:**
- The second (Ghibli) theme: built, playtested, then dropped (ADR-005).
- The shared leaderboard, and climbing against classmates' scores (M3, issue #2).
