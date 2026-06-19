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

## Non-functional requirements

- Works on school Chromebooks and phone browsers.
- Runs from a double-click (all data bundled).
- Free-tier hosting (GitHub Pages → Supabase free tier).
- No PII stored beyond a chosen display name (cap 16 chars).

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
