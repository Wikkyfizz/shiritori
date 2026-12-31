// Shiritori core game loop. Pure client-side, no backend.

const TIME_LIMIT = 180; // seconds
const START_LIVES = 3;
const ALPHA = "abcdefghijklmnopqrstuvwxyz";

// Build the dictionary once from the bundled blob (words.js sets WORD_BLOB).
const WORDS = new Set(window.WORD_BLOB.split(" "));
// Frequency list (freq.js sets FREQ_BLOB, most-common first). Lower rank = commoner.
const FREQ_LIST = window.FREQ_BLOB.split(" ");
const FREQ_RANK = new Map(FREQ_LIST.map((w, i) => [w, i]));

// Profanity blocklist (blocklist.js sets BLOCK_BLOB). Set BLOCK_ENABLED = false
// to accept any dictionary word regardless. Seeds are always kept clean.
const BLOCKED = new Set(window.BLOCK_BLOB.split(" "));
const BLOCK_ENABLED = true;

// Pool of common, clean words. The opening *letter* is taken from one of these
// (first letter), guaranteeing the round starts on a letter that has easy words.
const SEED_POOL = FREQ_LIST.slice(0, 3000).filter(w =>
  w.length >= 4 && w.length <= 6 && !"qxyz".includes(w[w.length - 1]) &&
  WORDS.has(w) && !BLOCKED.has(w));

const el = id => document.getElementById(id);
const up = s => s.toUpperCase();
const PREF_MOTION = !window.matchMedia || window.matchMedia("(prefers-reduced-motion: no-preference)").matches;

const state = {
  current: "",
  required: "",
  score: 0,
  lives: START_LIVES,
  timeLeft: TIME_LIMIT,
  used: new Set(),
  chain: [],        // ordered words this round (for the tracker)
  topScores: [],    // leaderboard loaded at round start (for the climb)
  mistakes: [],     // { word, reason, suggestion? }
  endReason: null,  // 'time' | 'mistakes'
  timerId: null,
  playing: false,
};

function showScreen(name) {
  for (const s of ["start", "game", "over"]) {
    el(`${s}-screen`).classList.toggle("hidden", s !== name);
  }
}

function randomSeed() {
  return SEED_POOL[Math.floor(Math.random() * SEED_POOL.length)];
}

function render() {
  el("score").textContent = state.score;
  el("lives").textContent = "❤️".repeat(state.lives) + "🖤".repeat(START_LIVES - state.lives);
  el("required-letter").textContent = up(state.required);
  renderScoreboard();
}

function renderTimer() {
  const m = Math.floor(state.timeLeft / 60);
  const s = String(state.timeLeft % 60).padStart(2, "0");
  el("timer").textContent = `${m}:${s}`;
}

// --- side rails (guarded: no-op where the elements aren't present, e.g. tests) ---

// Highlight a word's first and last letters — they carry the shiritori chain rule.
function edgeHtml(w) {
  if (w.length <= 1) return `<span class="edge">${escapeHtml(w)}</span>`;
  return `<span class="edge">${escapeHtml(w[0])}</span>` +
         escapeHtml(w.slice(1, -1)) +
         `<span class="edge">${escapeHtml(w[w.length - 1])}</span>`;
}

// Word-chain tracker — newest word on top.
function renderChain() {
  const box = el("wordchain");
  if (!box) return;
  box.innerHTML = state.chain.slice().reverse()
    .map((w, i) => `<li class="${i === 0 ? "now" : ""}">${edgeHtml(w)}</li>`)
    .join("");
}

// Step a long name down a size so it stays readable but still fits its row.
function nameClass(name) {
  const n = String(name).length;
  return n > 12 ? "nm nm-xs" : n > 9 ? "nm nm-sm" : "nm";
}

// How many rows fit the panel, so the board stays filled. Measured from a real
// row when one exists, else estimated; recomputed each render (handles resize).
function sbCapacity(box) {
  const sample = box.querySelector(".sb-row");
  const rowH = sample ? sample.getBoundingClientRect().height : 46;
  const gap = 7;
  return Math.max(3, Math.floor((box.clientHeight + gap) / (rowH + gap)));
}

// One ranked scoreboard. The top 3 (with medals) are always pinned at the top.
// Below them a platformer-style "camera" follows the You row: it sits at the
// bottom at 0 pts and climbs; once it reaches the middle the lower section scrolls
// to keep it centred (a few scores above and below). A "⋯" marks skipped ranks
// between the pinned top 3 and the window; it disappears as the window meets rank 4
// and You eventually rises into the pinned podium.
function renderScoreboard() {
  const box = el("scoreboard");
  if (!box) return;
  const scores = state.topScores || [];     // descending
  const me = state.score;
  const medals = ["🥇", "🥈", "🥉"];

  // Merge the live "You" row into the ranked list (>= so you sit above ties).
  const merged = [];
  let placed = false, rank = 0;
  for (const s of scores) {
    if (!placed && me >= s.score) merged.push({ name: "You", score: me, rank: ++rank, you: true }), placed = true;
    merged.push({ name: s.name, score: s.score, rank: ++rank, you: false });
  }
  if (!placed) merged.push({ name: "You", score: me, rank: ++rank, you: true });

  const you = merged.find(r => r.you);
  if (scores.length < 3)   you.hint = "set the record!";
  else if (you.rank > 3)   you.hint = `+${scores[2].score - me + 1} to 🥉`;
  else                     you.hint = "top 3! 🏆";

  // Layout: pin the top 3, then a camera window below that follows You.
  const total = merged.length;
  const cap = sbCapacity(box);
  const playerIdx = you.rank - 1;                  // 0-based index in merged
  let rows;
  if (total <= cap) {
    rows = merged;                                 // everything fits — show it all
  } else {
    const pinned = merged.slice(0, 3);
    const lowerAvail = cap - 3;                    // rows for the scrolling section
    const center = Math.floor((lowerAvail - 1) / 2);
    const start = Math.max(3, Math.min(playerIdx - center, total - lowerAvail));
    let lower = merged.slice(start, start + lowerAvail);
    if (start > 3) lower = [{ gap: true }].concat(lower.slice(1));  // "⋯" for skipped ranks
    rows = pinned.concat(lower);
  }

  // FLIP: remember where each row was so it can slide to its new slot (OSU-style).
  const prev = new Map();
  if (PREF_MOTION) for (const li of box.children) if (li.dataset.k) prev.set(li.dataset.k, li.getBoundingClientRect().top);

  box.innerHTML = rows.map(r => {
    if (r.gap) return `<li class="sb-gap">⋯</li>`;
    const lead = r.rank <= 3 ? medals[r.rank - 1] : r.rank;
    const cls = `sb-row${r.rank <= 3 ? ` r${r.rank}` : ""}${r.you ? " you" : ""}`;
    const hint = r.you && r.hint ? `<span class="hint">${r.hint}</span>` : "";
    const key = r.you ? "you" : `${r.name}#${r.score}`;
    return `<li class="${cls}" data-k="${escapeHtml(key)}"><span class="rank">${lead}</span>` +
           `<span class="name ${nameClass(r.name)}">${escapeHtml(r.name)}</span>${hint}` +
           `<span class="pts">${r.score}</span></li>`;
  }).join("");

  if (PREF_MOTION) for (const li of box.children) {
    const k = li.dataset.k;
    const oldTop = prev.get(k);
    if (oldTop == null) { li.classList.add("sb-enter"); continue; } // wasn't shown before → fade in
    const delta = oldTop - li.getBoundingClientRect().top;
    if (Math.abs(delta) > 0.5) {
      li.style.transform = `translateY(${delta}px)`;
      li.style.transition = "none";
      requestAnimationFrame(() => {
        li.style.transition = "transform .38s cubic-bezier(.2,.7,.2,1)";
        li.style.transform = "";
      });
    }
  }
}

async function loadScoreboard() {
  state.topScores = await getTopScores();
  renderScoreboard();
}

// Co-pilot ASCII faces — old-text-message style, a few per mood.
const FACES = {
  idle:  [":|", "-_-", "._.", "o_o", "=|"],
  good:  [":D", ":)", "^_^", "\\o/", "=D", "XD", ":P", ":3", "^o^", "=)", "(^_^)", "8D", ":>", "\\^o^/", "n_n"],
  bad:   [":(", ">_<", "T_T", ";_;", "D:", "o_O", ":'("],
  top3:  ["\\(^o^)/", "\\(^O^)/", "<(^_^)>", "(>^o^)>", "*\\o/*", "\\(°o°)/"],
  first: ["\\(^O^)/", "*\\(^o^)/*", "<(^O^<)", "(>^O^)>", "\\m/^o^\\m/", "\\(>w<)/"],
};
const FACE_CLASS = { good: "face-good", bad: "face-bad", top3: "face-top3", first: "face-first" };
const pick = a => a[Math.floor(Math.random() * a.length)];

function setFace(mood) {
  const f = el("face");
  if (!f) return;
  f.textContent = pick(FACES[mood] || FACES.idle);
  f.className = "face" + (FACE_CLASS[mood] ? " " + FACE_CLASS[mood] : "");
}

// Flash a reaction face, then settle back to idle. Big milestones linger longer.
function funzoneReact(mood) {
  const f = el("face");
  if (!f) return;
  clearTimeout(f._resetId);
  void f.offsetWidth;          // restart the reaction animation
  setFace(mood);
  const hold = mood === "first" ? 1700 : mood === "top3" ? 1300 : 1100;
  f._resetId = setTimeout(() => setFace("idle"), hold);
}

// Encouraging flavor shown in the feedback box on a correct word.
const GOOD_FLAVOR = [
  { en: "Nice!",   jp: "いいね！" },
  { en: "Good!",   jp: "グッド！" },
  { en: "Great!",  jp: "すごい！" },
  { en: "Cool!",   jp: "かっこいい！" },
  { en: "Yes!",    jp: "そのちょうし！" },
  { en: "Sharp!",  jp: "さえてる！" },
];

// Bilingual message in the feedback box. Both args are HTML (caller escapes input).
function setMessage(en, jp, kind) {
  const m = el("message");
  m.className = "message" + (kind ? ` ${kind}` : "");
  m.querySelector(".msg-en").innerHTML = en || "&nbsp;";
  m.querySelector(".msg-jp").innerHTML = jp || "";
}

function tick() {
  state.timeLeft -= 1;
  renderTimer();
  if (state.timeLeft <= 0) {
    state.endReason = "time";
    endGame();
  }
}

function startGame() {
  Object.assign(state, {
    current: "",                 // no seed word — the chain starts empty
    required: randomSeed()[0],   // open on a letter that has easy words
    score: 0,
    lives: START_LIVES,
    timeLeft: TIME_LIMIT,
    used: new Set(),
    chain: [],
    mistakes: [],
    endReason: null,
    playing: true,
  });
  render();
  renderChain();
  renderTimer();
  loadScoreboard();          // async; renders the rail when ready
  setMessage(" ", "");
  setFace("idle");
  showScreen("game");
  const input = el("word-input");
  input.value = "";
  input.classList.remove("shake");   // clear any leftover red shake from the last round's final mistake
  input.focus();
  state.timerId = setInterval(tick, 1000);
}

// --- validation ---

// Returns null if valid, else { reason, suggestion? }.
function classify(word) {
  if (word.length < 3) return { reason: "short" };
  if (word[0] !== state.required) return { reason: "letter" };
  if (state.used.has(word)) return { reason: "repeat" };
  if (BLOCK_ENABLED && BLOCKED.has(word)) return { reason: "blocked" }; // no hint
  if (!WORDS.has(word)) return { reason: "unknown", suggestion: suggest(word) };
  return null;
}

// All strings one edit away from `word`.
function edits1(word) {
  const out = new Set();
  for (let i = 0; i <= word.length; i++) {
    if (i < word.length) out.add(word.slice(0, i) + word.slice(i + 1)); // delete
    if (i < word.length - 1)
      out.add(word.slice(0, i) + word[i + 1] + word[i] + word.slice(i + 2)); // transpose
    for (const c of ALPHA) {
      out.add(word.slice(0, i) + c + word.slice(i)); // insert
      if (i < word.length) out.add(word.slice(0, i) + c + word.slice(i + 1)); // replace
    }
  }
  out.delete(word);
  return out;
}

// Nearest real word one typo away — preferring a legal, unused next move.
function suggest(word) {
  const cands = [...edits1(word)].filter(w =>
    w.length >= 3 && WORDS.has(w) && !(BLOCK_ENABLED && BLOCKED.has(w)));
  if (!cands.length) return null;
  const legal = cands.filter(w => w[0] === state.required && !state.used.has(w));
  const pool = legal.length ? legal : cands;
  const rank = w => FREQ_RANK.has(w) ? FREQ_RANK.get(w) : Infinity;
  pool.sort((a, b) => rank(a) - rank(b) || a.length - b.length);
  return pool[0];
}

// Suggestion with the corrected region highlighted.
function highlightDiff(typed, sugg) {
  let p = 0;
  while (p < typed.length && p < sugg.length && typed[p] === sugg[p]) p++;
  let s = 0;
  while (s < typed.length - p && s < sugg.length - p &&
         typed[typed.length - 1 - s] === sugg[sugg.length - 1 - s]) s++;
  const mid = sugg.slice(p, sugg.length - s);
  return escapeHtml(sugg.slice(0, p)) +
    (mid ? `<span class="fix">${escapeHtml(mid)}</span>` : "") +
    escapeHtml(sugg.slice(sugg.length - s));
}

// --- play ---

function shakeInput() {
  const input = el("word-input");
  input.classList.remove("shake");
  void input.offsetWidth; // reflow so the animation can re-trigger
  input.classList.add("shake");
}

// Float the typed word out of the box and let it fall away.
function flyAway(word, badFirst) {
  const input = el("word-input");
  const wrap = el("entry-wrap");
  const fly = document.createElement("div");
  fly.className = "flyaway";
  fly.innerHTML = badFirst
    ? `<span class="bad-letter">${escapeHtml(word[0])}</span>${escapeHtml(word.slice(1))}`
    : escapeHtml(word);
  fly.style.left = `${input.offsetLeft}px`;
  fly.style.top = `${input.offsetTop}px`;
  fly.style.width = `${input.offsetWidth}px`;
  fly.style.height = `${input.offsetHeight}px`;
  wrap.appendChild(fly);
  fly.addEventListener("animationend", () => fly.remove());
}

// A blocked word may be real English, so it isn't a mistake: no life lost, and
// it stays out of the end-of-round review list.
function handleBlocked() {
  setMessage("Not allowed here. Try another word.", "この ことばは つかえないよ。", "bad");
  shakeInput();
  const input = el("word-input");
  input.value = "";
  input.focus();
}

function handleMistake(word, info) {
  state.lives -= 1;
  render();
  shakeInput();
  funzoneReact("bad");
  state.mistakes.push({ word, reason: info.reason, suggestion: info.suggestion });
  const input = el("word-input");

  switch (info.reason) {
    case "letter":
      setMessage(`Start with “${up(state.required)}”.`,
                 `「${up(state.required)}」で はじめてね。`, "bad");
      flyAway(word, true);
      input.value = "";
      break;
    case "repeat":
      setMessage("Already used that word.", "もう つかった たんご だよ。", "bad");
      flyAway(word, false);
      input.value = "";
      break;
    case "short":
      setMessage("3 letters or more.", "3もじ いじょう。", "bad");
      input.select(); // keep it — one keystroke clears
      break;
    case "unknown":
      if (info.suggestion) {
        setMessage(`Close! Did you mean: ${highlightDiff(word, info.suggestion)} ?`,
                   `おしい！もしかして: ${escapeHtml(info.suggestion)} ？`, "bad");
        input.select(); // keep it so they can fix or clear in one stroke
      } else {
        setMessage("Not an English word.", "えいごに ない たんご だよ。", "bad");
        flyAway(word, false);
        input.value = "";
      }
      break;
  }

  if (state.lives <= 0) {
    state.endReason = "mistakes";
    endGame();
  }
  input.focus();
}

function submitWord(raw) {
  if (!state.playing) return;
  const word = raw.trim().toLowerCase();
  if (!word) return;

  const info = classify(word);
  if (info && info.reason === "blocked") {
    handleBlocked();
  } else if (info) {
    handleMistake(word, info);
  } else {
    // Rank before/after this point decides whether to fire a milestone face.
    const topS = state.topScores || [];
    const rankFor = sc => topS.filter(s => s.score > sc).length + 1;
    const before = rankFor(state.score);

    state.score += 1;
    state.used.add(word);
    state.current = word;
    state.required = word[word.length - 1];
    state.chain.push(word);
    render();
    renderChain();

    const after = rankFor(state.score);
    let mood = "good";
    if (after === 1 && before > 1)       mood = "first"; // just took the lead
    else if (after <= 3 && before > 3)   mood = "top3";  // just broke into the top 3
    funzoneReact(mood);

    const flavor = pick(GOOD_FLAVOR);
    setMessage(flavor.en, flavor.jp, "good");

    const input = el("word-input");
    input.classList.remove("shake");   // clear any leftover error highlight
    input.value = "";
    input.focus();
  }
}

// --- end screen ---

function endGame() {
  if (!state.playing) return;
  state.playing = false;          // locks input immediately (submitWord guards on this)
  clearInterval(state.timerId);
  // On a 3-mistake loss, let the shake + sad face play before cutting away.
  const delay = (state.endReason === "mistakes" && PREF_MOTION) ? 900 : 0;
  if (delay) setTimeout(showOverScreen, delay);
  else showOverScreen();
}

function showOverScreen() {
  el("final-score").textContent = state.score;

  const reasons = {
    time: ["⏰ Time's up!", "じかんぎれ！"],
    mistakes: ["💥 3 mistakes — game over.", "ミス3かいで おわり。"],
  };
  const r = reasons[state.endReason] || reasons.mistakes;
  el("end-reason").innerHTML = `<span class="er-en">${r[0]}</span><span class="er-jp">${r[1]}</span>`;

  renderMistakes();
  renderPerf();
  el("name-input").value = "";
  el("save-form").querySelector("button").disabled = false;
  showScreen("over");
  renderBoard({ provisional: state.score });
  spawnConfetti();
}

// Lightweight no-library confetti: a burst of falling, spinning pieces.
function spawnConfetti() {
  const layer = el("confetti");
  if (!layer || !PREF_MOTION) return;
  layer.innerHTML = "";
  const colors = ["#4cebf4", "#ffe46b", "#6cf08a", "#ff7488", "#a78bfa"];
  const N = 70;
  for (let i = 0; i < N; i++) {
    const p = document.createElement("i");
    p.className = "confetti-bit";
    p.style.left = Math.random() * 100 + "%";
    p.style.background = colors[i % colors.length];
    p.style.animationDelay = (Math.random() * 0.5).toFixed(2) + "s";
    p.style.animationDuration = (1.6 + Math.random() * 1.4).toFixed(2) + "s";
    p.style.transform = `rotate(${Math.random() * 360}deg)`;
    p.addEventListener("animationend", () => p.remove());
    layer.appendChild(p);
  }
}

function renderMistakes() {
  const box = el("mistakes-review");
  if (!state.mistakes.length) {
    box.innerHTML = "";
    return;
  }
  const items = state.mistakes.map(m => {
    const fix = m.suggestion
      ? ` → <span class="good-word">${escapeHtml(m.suggestion)}</span>`
      : "";
    return `<li><span class="bad-word">${escapeHtml(m.word)}</span>${fix}</li>`;
  }).join("");
  box.innerHTML =
    `<h3>Review these / <span class="jp-inline">ふくしゅう</span></h3>` +
    `<ul class="review-list">${items}</ul>`;
}

// Longest / shortest of the words played (pure, so it's unit-testable).
function bestWords(words) {
  if (!words.length) return null;
  let longest = words[0], shortest = words[0];
  for (const w of words) {
    if (w.length > longest.length) longest = w;
    if (w.length < shortest.length) shortest = w;
  }
  return { longest, shortest };
}

function renderPerf() {
  const box = el("perf-summary");
  if (!box) return;
  const best = bestWords(state.chain); // every word is the player's now (no seed)
  box.innerHTML = best
    ? `<div class="perf-item"><span class="perf-label">Longest</span><span class="perf-word">${escapeHtml(best.longest)}</span></div>` +
      `<div class="perf-item"><span class="perf-label">Shortest</span><span class="perf-word">${escapeHtml(best.shortest)}</span></div>`
    : "";
}

// Render the leaderboard. `provisional` inserts a blinking "Your score" row at
// its rank (pre-save); `mine` highlights the just-saved {name, score} row.
async function renderBoard({ provisional = null, mine = null } = {}) {
  const list = el("leaderboard-list");
  if (!list) return;
  const scores = await getTopScores();
  if (!scores.length && provisional == null) {
    list.innerHTML = '<li class="empty">No scores yet.</li>';
    return;
  }
  const youRow = `<li class="lb-you blink"><span class="lb-name">Your score / <span class="jp-inline">スコア</span></span><span class="lb-score">${provisional}</span></li>`;
  const rows = [];
  let placed = false, highlighted = false;
  for (const s of scores) {
    if (provisional != null && !placed && provisional > s.score) { rows.push(youRow); placed = true; }
    const isMine = mine && !highlighted && s.name === mine.name && s.score === mine.score;
    if (isMine) highlighted = true;
    rows.push(`<li class="${isMine ? "lb-you" : ""}"><span class="lb-name ${nameClass(s.name)}">${escapeHtml(s.name)}</span><span class="lb-score">${s.score}</span></li>`);
  }
  if (provisional != null && !placed) rows.push(youRow);
  list.innerHTML = rows.slice(0, 20).join("");
  const mark = list.querySelector(".lb-you");
  if (mark) mark.scrollIntoView({ block: "nearest" });
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// --- wiring ---

el("start-btn").addEventListener("click", startGame);
el("again-btn").addEventListener("click", startGame);

el("entry-form").addEventListener("submit", e => {
  e.preventDefault();
  submitWord(el("word-input").value);
});

// Clear the red error highlight as soon as the student edits the word.
el("word-input").addEventListener("input", () => el("word-input").classList.remove("shake"));

el("save-form").addEventListener("submit", async e => {
  e.preventDefault();
  const name = (el("name-input").value.trim() || "anon").slice(0, 16);
  const score = Number(el("final-score").textContent);
  await submitScore(name, score);
  await renderBoard({ mine: { name, score } });
  e.target.querySelector("button").disabled = true;
});

el("how-to-btn").addEventListener("click", () => el("instructions").showModal());
el("help-btn").addEventListener("click", () => el("instructions").showModal());
el("close-instructions").addEventListener("click", () => el("instructions").close());

// Show any existing leaderboard on load.
renderBoard();
