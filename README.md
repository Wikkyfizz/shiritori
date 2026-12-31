# Shiritori — English Word Chain

A browser word-chain game for ESL students. Type a word that starts with the
**last letter** of the previous word. 3-letter minimum, no repeats, 3 lives,
3-minute timer. Each valid word = 1 point.

**Play it:** https://wikkyfizz.github.io/shiritori/ · **Why it works the way it
does:** [DESIGN.md](DESIGN.md)

Planned and directed by Brandon; code written with AI coding tools.

Built as a static site (plain HTML/CSS/JS) — no build step.

## Run locally

Just open `index.html` in a browser (double-click). The dictionary
(`words.js`, ~133k words) is bundled, so no server is needed.

## Deploy (GitHub Pages)

1. Push this repo to GitHub.
2. Settings → Pages → deploy from `main` / root.
3. Share the `…github.io/shiritori/` link with students.

## Leaderboard

Scores save to **localStorage**, so each device has its own Top 20. A shared
leaderboard is designed but not built; the steps are below.

### Swapping in Supabase (phase 3)

Only `leaderboard.js` changes — `game.js` is untouched. Steps:

1. Create a free project at supabase.com.
2. Make a table `scores` with columns: `name` (text), `score` (int8),
   `created_at` (timestamptz, default now()).
3. Enable Row Level Security; add policies allowing anon `insert` and `select`.
4. Replace the two function bodies in `leaderboard.js`:

```js
const SUPABASE_URL = "https://YOUR-PROJECT.supabase.co";
const SUPABASE_KEY = "YOUR-ANON-KEY"; // public anon key, safe in client

async function getTopScores() {
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/scores?select=name,score&order=score.desc&limit=20`,
    { headers: { apikey: SUPABASE_KEY } });
  return res.json();
}

async function submitScore(name, score) {
  await fetch(`${SUPABASE_URL}/rest/v1/scores`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_KEY,
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify({ name: name.slice(0, 16), score }),
  });
  return getTopScores();
}
```

**Note:** a client-only leaderboard means scores aren't cheat-proof — a
determined student could POST a fake score via the API. Fine for a classroom;
flag it if it becomes a problem (a tiny serverless function could sign scores).

## Data files

- `words.js` — accepted dictionary, ~133k words, built from the
  [English Speller Database](https://github.com/en-wl/wordlist) (size 70, US + GB
  spelling, variant level 4, diacritics stripped). Kept: lowercase entries of 3+
  letters. Added by hand: days, months, holidays, and common places and
  nationalities. The licence notice is at the top of the file and must stay there.
  To swap in a graded ESL list, regenerate it as `window.WORD_BLOB="w1 w2 …";`.
- `freq.js` — top 50k words by frequency, used to **rank typo suggestions**
  (common words win) and to pick **approachable starting words**. Acceptance
  does NOT depend on frequency — any correctly-spelled dictionary word passes.
- `blocklist.js` — profanity list. Blocked words are never used as the starting
  word, never suggested, and (by default) not accepted. To accept any
  dictionary word regardless, set `BLOCK_ENABLED = false` in `game.js`.

All three are bundled, so the game still runs from a double-click.
