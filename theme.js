// Theme toggle (Pixel / Ghibli) with persistence. Presentation only —
// independent of game.js. Defensive: no-ops if the toggle isn't present.

(function () {
  const KEY = "shiritori.theme";
  const body = document.body;
  const btns = document.querySelectorAll(".toggle button[data-theme]");
  if (!btns.length) return;

  function apply(theme) {
    body.classList.remove("pixel", "ghibli");
    body.classList.add(theme);
    btns.forEach(b => b.classList.toggle("active", b.dataset.theme === theme));
    try { localStorage.setItem(KEY, theme); } catch (e) { /* private mode */ }
  }

  let saved = "pixel";
  try { saved = localStorage.getItem(KEY) || "pixel"; } catch (e) { /* ignore */ }
  apply(saved === "ghibli" ? "ghibli" : "pixel");

  btns.forEach(b => b.addEventListener("click", () => apply(b.dataset.theme)));
})();
