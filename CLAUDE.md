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
- **Intake lives in GitHub Issues**, not a file. Bugs use the `bug` label,
  design/feature changes use `enhancement`; group by milestone. Read them with
  `gh issue list` / `gh issue view <n>`. "Work the backlog" = pick up open
  issues, fix, and close with a commit reference. A substantial `enhancement`
  gets a short RFC + an ADR in `DESIGN.md` before implementation.
- **Tests live in `test.html`** — they cover the 10 functional requirements in
  `DESIGN.md` against the real (unmodified) `game.js`. Double-click to run in a
  browser, or run headlessly and read the `#summary`:

  ```
  msedge --headless --dump-dom "file:///C:/Projects/shiritori/test.html"
  ```

  (full path on Windows: `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`).
  When you add a behavior, add or update its requirement test here.
