# CLAUDE.md — Shiritori

Project-specific instructions for agents working in this repo. (Brandon's global
coding guidelines in `~/.claude/CLAUDE.md` already apply — don't repeat them.)

## What this is

A static-site English word-chain game for ESL students. Plain HTML/CSS/JS, no
build step, runnable from a double-click. See `DESIGN.md` for goals/non-goals,
requirements, and decisions; `README.md` for architecture and deploy.

## File map

- `index.html` — page + UI wiring
- `game.js` — **the rules engine** (chain, length, repeats, lives, timer,
  scoring, blocklist, typo suggestions). Most logic lives here.
- `leaderboard.js` — score persistence. localStorage now; Supabase in phase 3.
  **Swapping the backend should touch only this file.**
- `style.css` — styling
- `words.js` — bundled dictionary (~370k words). **Large generated file — don't
  hand-edit; regenerate.**
- `freq.js` — frequency list for ranking typo suggestions + picking start words.
  **Large generated file — don't hand-edit.**
- `blocklist.js` — profanity list

## Conventions

- **Keep it double-click runnable.** No framework, no bundler, no server
  dependency for local play. (This is a non-goal in `DESIGN.md`, not an
  oversight.)
- **Don't reformat or "improve" the big data files** (`words.js`, `freq.js`).
- **Backend changes go in `leaderboard.js` only** — leave `game.js` untouched.

## How to work here

- **Thin slices.** One testable behavior per change so the diff stays reviewable.
- **`DESIGN.md` is the brief.** If a request conflicts with a non-goal there, say
  so before building — don't silently expand scope.
- **`bugs.md` is the feedback queue.** "Work through bugs.md" means: read it, fix
  top to bottom, move each fixed item to the Fixed section with a note.
- **No tests exist yet.** When asked to add them, target the 10 functional
  requirements in `DESIGN.md` against `game.js` — those are the spec.
