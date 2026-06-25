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

// Starting words: common, recognizable, with endings that have follow-ups.
const SEED_POOL = FREQ_LIST.slice(0, 3000).filter(w =>
  w.length >= 4 && w.length <= 6 && !"qxyz".includes(w[w.length - 1]) &&
  WORDS.has(w) && !BLOCKED.has(w));

const el = id => document.getElementById(id);
const up = s => s.toUpperCase();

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
  el("current-word").textContent = state.current;
  el("required-letter").textContent = up(state.required);
  renderScoreboard();
}

function renderTimer() {
  const m = Math.floor(state.timeLeft / 60);
  const s = String(state.timeLeft % 60).padStart(2, "0");
  el("timer").textContent = `${m}:${s}`;
}

// --- side rails (guarded: no-op where the elements aren't present, e.g. tests) ---

// Word-chain tracker — newest word on top.
function renderChain() {
  const box = el("wordchain");
  if (!box) return;
  box.innerHTML = state.chain.slice().reverse()
    .map((w, i) => `<li class="${i === 0 ? "now" : ""}">${escapeHtml(w)}</li>`)
    .join("");
}

function ordinal(n) {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

// Scoreboard — top 3 pinned + a "climb" of the player rising past saved scores.
function renderScoreboard() {
  const podiumEl = el("podium");
  const climbEl = el("climb");
  if (!podiumEl && !climbEl) return;
  const scores = state.topScores || [];     // descending
  const medals = ["🥇", "🥈", "🥉"];

  if (podiumEl) {
    podiumEl.innerHTML = scores.length
      ? scores.slice(0, 3).map((s, i) =>
          `<li class="pod p${i + 1}"><span class="medal">${medals[i]}</span>` +
          `<span class="pod-name">${escapeHtml(s.name)}</span>` +
          `<span class="pod-pts">${s.score}</span></li>`).join("")
      : `<li class="pod empty">Be the first!</li>`;
  }

  if (climbEl) {
    const me = state.score;
    const rank = scores.filter(s => s.score > me).length + 1;
    const passed = scores.filter(s => s.score < me).slice(0, 4); // scores desc → nearest below first

    let hint;
    if (scores.length < 3)      hint = "set the record!";
    else if (rank > 3)          hint = `+${scores[2].score - me + 1} to 🥉`;
    else                        hint = "top 3! 🏆";

    climbEl.innerHTML =
      `<li class="cl you"><span class="r">${rank}</span><span class="n">You</span>` +
      `<span class="hint">${hint}</span><span class="p">${me}</span></li>` +
      passed.map(s =>
        `<li class="cl passed"><span class="r"></span>` +
        `<span class="n">${escapeHtml(s.name)} <span class="ck">✓</span></span>` +
        `<span class="p">${s.score}</span></li>`).join("");

    const label = el("climb-label");
    if (label) label.textContent = `The climb ↑ you're ${ordinal(rank)}`;
  }
}

async function loadScoreboard() {
  state.topScores = await getTopScores();
  renderScoreboard();
}

// Trigger a funzone character reaction for 1.1 s, then reset.
function funzoneReact(cls) {
  document.querySelectorAll(".funzone").forEach(fz => {
    fz.classList.remove("react-good", "react-bad");
    void fz.offsetWidth; // restart animation
    fz.classList.add(cls);
    setTimeout(() => fz.classList.remove(cls), 1100);
  });
}

// Bilingual message under the input. Both args are HTML (caller escapes input).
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
    current: randomSeed(),
    score: 0,
    lives: START_LIVES,
    timeLeft: TIME_LIMIT,
    used: new Set(),
    mistakes: [],
    endReason: null,
    playing: true,
  });
  state.required = state.current[state.current.length - 1];
  state.used.add(state.current);
  state.chain = [state.current];
  render();
  renderChain();
  renderTimer();
  loadScoreboard();          // async; renders the rail when ready
  setMessage(" ", "");
  showScreen("game");
  el("word-input").value = "";
  el("word-input").focus();
  state.timerId = setInterval(tick, 1000);
}

// --- validation ---

// Returns null if valid, else { reason, suggestion? }.
function classify(word) {
  if (word.length < 3) return { reason: "short" };
  if (word[0] !== state.required) return { reason: "letter" };
  if (state.used.has(word)) return { reason: "repeat" };
  if (BLOCK_ENABLED && BLOCKED.has(word)) return { reason: "unknown" }; // no hint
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

function handleMistake(word, info) {
  state.lives -= 1;
  render();
  shakeInput();
  funzoneReact("react-bad");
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
        setMessage(`Did you mean: ${highlightDiff(word, info.suggestion)} ?`,
                   `もしかして: ${escapeHtml(info.suggestion)} ？`, "bad");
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
  if (info) {
    handleMistake(word, info);
  } else {
    state.score += 1;
    state.used.add(word);
    state.current = word;
    state.required = word[word.length - 1];
    state.chain.push(word);
    render();
    renderChain();
    setMessage(" ", "");
    funzoneReact("react-good");
    const input = el("word-input");
    input.classList.remove("shake");   // clear any leftover error highlight
    input.value = "";
    input.focus();
  }
}

// --- end screen ---

function endGame() {
  if (!state.playing) return;
  state.playing = false;
  clearInterval(state.timerId);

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
  const best = bestWords(state.chain.slice(1)); // exclude the given seed word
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
  const youRow = `<li class="lb-you blink"><span class="lb-name">Your score / <span class="jp-inline">なまえ</span></span><span class="lb-score">${provisional}</span></li>`;
  const rows = [];
  let placed = false, highlighted = false;
  for (const s of scores) {
    if (provisional != null && !placed && provisional > s.score) { rows.push(youRow); placed = true; }
    const isMine = mine && !highlighted && s.name === mine.name && s.score === mine.score;
    if (isMine) highlighted = true;
    rows.push(`<li class="${isMine ? "lb-you" : ""}"><span class="lb-name">${escapeHtml(s.name)}</span><span class="lb-score">${s.score}</span></li>`);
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
