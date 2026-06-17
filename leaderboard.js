// Leaderboard interface. Two functions: getTopScores() and submitScore().
// v1 backs them with localStorage (per-device). To make scores shared across
// students' phones, replace the bodies below with Supabase calls — nothing in
// game.js needs to change. See README for the swap.

const LB_KEY = "shiritori.scores";
const LB_LIMIT = 20;

// Returns a Promise of [{ name, score }] sorted high-to-low, top 20.
async function getTopScores() {
  const raw = localStorage.getItem(LB_KEY);
  const scores = raw ? JSON.parse(raw) : [];
  return scores.sort((a, b) => b.score - a.score).slice(0, LB_LIMIT);
}

// Saves one score. Returns a Promise of the updated top list.
async function submitScore(name, score) {
  const raw = localStorage.getItem(LB_KEY);
  const scores = raw ? JSON.parse(raw) : [];
  scores.push({ name: name.slice(0, 16), score });
  scores.sort((a, b) => b.score - a.score);
  const trimmed = scores.slice(0, 100); // keep a few extra locally
  localStorage.setItem(LB_KEY, JSON.stringify(trimmed));
  return trimmed.slice(0, LB_LIMIT);
}
