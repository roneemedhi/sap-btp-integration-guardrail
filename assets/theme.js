// Synchronous pre-paint theme selection (external file, CSP script-src 'self').
// Saved choice wins; otherwise the operating system preference decides.
(function () {
  var saved = null;
  try { saved = window.localStorage.getItem("btpguardrail-theme"); } catch (e) { /* storage unavailable */ }
  var theme = saved === "light" || saved === "dark"
    ? saved
    : (window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
  document.documentElement.dataset.theme = theme;
})();
