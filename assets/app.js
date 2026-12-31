import {
  SAMPLE_INTEGRATIONS, assessIntegration, clampVolume, filterByGrade, flowStations,
  generateADR, labelFor, normaliseIntegration, sanitiseIntegrations, summarise,
  summaryText, toCSV, validateIntegration,
} from "./logic.js";

const STORAGE_KEY = "btpguardrail-integrations-v1";
const THEME_KEY = "btpguardrail-theme";
const $ = (id) => document.getElementById(id);

function loadIntegrations() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const clean = sanitiseIntegrations(JSON.parse(raw));
      if (clean) return clean;
    }
  } catch { /* fall through to samples */ }
  return structuredClone(SAMPLE_INTEGRATIONS);
}

let integrations = loadIntegrations();
let flowId = integrations[0]?.id ?? null;
let activeStation = 0;
let orbitAngle = 0;
let zoom = 1;

function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(integrations)); } catch { /* storage unavailable */ }
}

function setStatus(message) { $("status").textContent = message; }

function escapeHtml(value) {
  return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

/* ---------- Integration flow walkthrough ---------- */
const STATUS_WORD = { pass: "Pass", warn: "Check", fail: "Fail" };

function flowItem() {
  return integrations.find((i) => i.id === flowId) ?? integrations[0] ?? null;
}

function applyOrbit() {
  $("orbit").style.transform = `rotateX(-8deg) rotateY(${orbitAngle}deg) scale(${zoom})`;
}

function layoutStations() {
  const radius = window.matchMedia("(max-width: 520px)").matches ? 122 : 205;
  document.querySelectorAll(".station").forEach((el, i) => {
    el.style.transform = `rotateY(${i * 60}deg) translateZ(${radius}px)`;
  });
}

function renderFlow() {
  const select = $("flowSelect");
  const item = flowItem();
  flowId = item?.id ?? null;
  select.innerHTML = integrations
    .map((i) => `<option value="${escapeHtml(i.id)}">${escapeHtml(i.name)}</option>`)
    .join("");
  if (item) select.value = item.id;
  select.disabled = !item;
  $("tourNext").disabled = !item;
  $("tourPrev").disabled = !item;

  if (!item) {
    $("orbit").innerHTML = "";
    $("stationList").innerHTML = "";
    $("tourCaption").textContent = "Add an integration or reset the fictional samples to walk its flow.";
    return;
  }
  const stations = flowStations(item);
  activeStation = Math.min(activeStation, stations.length - 1);
  $("orbit").innerHTML = stations.map((s, i) => `
    <div class="station ${s.status}${i === activeStation ? " is-active" : ""}">
      <span class="station-step">Station ${i + 1} of ${stations.length}</span>
      <span class="station-title">${escapeHtml(s.title)}</span>
      <span class="station-status">${STATUS_WORD[s.status]}</span>
    </div>`).join("");
  $("stationList").innerHTML = stations.map((s, i) => `
    <li><button type="button" class="btn hotspot ${s.status}" data-station="${i}" aria-current="${i === activeStation}">
      <span class="hotspot-head"><strong>${i + 1}. ${escapeHtml(s.title)}</strong>
      <span class="hotspot-status">${STATUS_WORD[s.status]}</span></span>
      <span class="hotspot-detail">${escapeHtml(s.detail)}</span>
    </button></li>`).join("");
  document.querySelectorAll("[data-station]").forEach((btn) =>
    btn.addEventListener("click", () => goToStation(Number(btn.dataset.station))));
  layoutStations();
  applyOrbit();
  updateCaption(stations);
}

function updateCaption(stations = flowItem() ? flowStations(flowItem()) : []) {
  const s = stations[activeStation];
  if (!s) return;
  $("tourCaption").textContent = `Station ${activeStation + 1} of ${stations.length}: ${s.title} — ${STATUS_WORD[s.status]}. ${s.detail}`;
  $("tourNext").textContent = activeStation === stations.length - 1
    ? "Guided tour: restart"
    : "Guided tour: next station";
}

function goToStation(index) {
  const item = flowItem();
  if (!item) return;
  const stations = flowStations(item);
  activeStation = ((index % stations.length) + stations.length) % stations.length;
  orbitAngle = -activeStation * 60;
  renderFlow();
}

/* ---------- Landscape + cards ---------- */
function render() {
  const summary = summarise(integrations);
  $("statTotal").textContent = summary.total;
  $("statAverage").textContent = summary.averageScore;
  $("statCritical").textContent = summary.criticalGaps;
  $("statHigh").textContent = summary.highGaps;
  $("gradeLine").textContent = `Grades — A: ${summary.byGrade.A} · B: ${summary.byGrade.B} · C: ${summary.byGrade.C} · D: ${summary.byGrade.D} · F: ${summary.byGrade.F}`;

  const visible = filterByGrade(integrations, $("gradeFilter").value);
  $("emptyState").hidden = visible.length > 0;
  $("integrationList").innerHTML = visible.map((item) => {
    const a = assessIntegration(item);
    const gaps = a.gaps.length
      ? `<ul class="gaps">${a.gaps.map((g) => `<li class="${g.severity}"><span class="sev">${escapeHtml(g.severity)}</span> <strong>${escapeHtml(g.title)}</strong><br>${escapeHtml(g.detail)}<br><em>Fix:</em> ${escapeHtml(g.recommendation)}</li>`).join("")}</ul>`
      : `<p class="no-gaps">No control gaps identified. Guardrails satisfied.</p>`;
    const breakdown = a.breakdown.map((b) => `<li>${escapeHtml(b.label)}: ${b.points}/${b.max}</li>`).join("")
      + a.penalties.map((p) => `<li>${escapeHtml(p)}</li>`).join("");
    return `<article class="card">
      <div class="card-head">
        <div><h3>${escapeHtml(item.name)}</h3>
        <p class="route">${escapeHtml(item.source)} → ${escapeHtml(item.target)}</p></div>
        <div class="score"><span class="score-num">${a.score}</span><span class="grade grade-${a.grade}">Grade ${a.grade}</span></div>
      </div>
      <div class="meter" role="img" aria-label="Guardrail score ${a.score} out of 100"><div class="meter-fill" data-score="${a.score}"></div></div>
      <div class="pills">
        <span class="pill">${escapeHtml(labelFor(item.pattern))}</span>
        <span class="pill">${escapeHtml(labelFor(item.sensitivity))} data</span>
        <span class="pill">${escapeHtml(labelFor(item.auth))}</span>
        <span class="pill">${Number(item.volumePerDay).toLocaleString("en-GB")}/day</span>
        <span class="pill">${escapeHtml(labelFor(item.errorHandling))}</span>
        <span class="pill">Monitoring: ${escapeHtml(labelFor(item.monitoring, "monitoring"))}</span>
        <span class="pill">Idempotent: ${escapeHtml(labelFor(item.idempotency))}</span>
        <span class="pill">Retry: ${escapeHtml(labelFor(item.retry))}</span>
        ${item.containsPII ? '<span class="pill pii">Contains PII</span>' : '<span class="pill">No PII</span>'}
      </div>
      <ul class="breakdown">${breakdown}</ul>
      ${gaps}
      <div class="card-actions">
        <button type="button" class="btn" data-flow="${escapeHtml(item.id)}">View flow</button>
        <button type="button" class="btn" data-adr="${escapeHtml(item.id)}">Generate ADR</button>
        <button type="button" class="btn btn-danger" data-delete="${escapeHtml(item.id)}" aria-label="Delete ${escapeHtml(item.name)}">Delete</button>
      </div>
    </article>`;
  }).join("");

  document.querySelectorAll(".meter-fill").forEach((el) => {
    el.style.transform = `scaleX(${Math.max(0, Math.min(100, Number(el.dataset.score) || 0)) / 100})`;
  });
  document.querySelectorAll("[data-delete]").forEach((btn) => btn.addEventListener("click", () => {
    const item = integrations.find((i) => i.id === btn.dataset.delete);
    integrations = integrations.filter((i) => i.id !== btn.dataset.delete);
    if (flowId === btn.dataset.delete) { flowId = integrations[0]?.id ?? null; activeStation = 0; orbitAngle = 0; }
    save(); render(); renderFlow();
    setStatus(item ? `Deleted “${item.name}”.` : "Integration deleted.");
  }));
  document.querySelectorAll("[data-adr]").forEach((btn) => btn.addEventListener("click", () => {
    const item = integrations.find((i) => i.id === btn.dataset.adr);
    if (!item) return;
    $("adrOutput").value = generateADR(item);
    setStatus(`ADR generated for “${item.name}”.`);
    $("adrOutput").focus();
  }));
  document.querySelectorAll("[data-flow]").forEach((btn) => btn.addEventListener("click", () => {
    flowId = btn.dataset.flow;
    activeStation = 0; orbitAngle = 0;
    renderFlow();
    $("flowHeading").scrollIntoView({ block: "start" });
    setStatus("Flow walkthrough updated. Use the guided tour or station list to step through it.");
  }));
}

async function copyText(text, successMessage) {
  if (!text.trim()) { setStatus("Nothing to copy yet."); return; }
  try {
    await navigator.clipboard.writeText(text);
    setStatus(successMessage);
  } catch {
    const area = document.createElement("textarea");
    area.value = text; document.body.appendChild(area); area.select();
    const ok = document.execCommand("copy"); area.remove();
    setStatus(ok ? successMessage : "Copy failed in this browser; select the text and copy manually.");
  }
}

/* ---------- Theme (initial value set pre-paint by assets/theme.js) ---------- */
function applyTheme(theme, persist = true) {
  document.documentElement.dataset.theme = theme;
  const toggle = $("themeToggle");
  toggle.setAttribute("aria-pressed", String(theme === "dark"));
  toggle.textContent = theme === "dark" ? "Dark theme" : "Light theme";
  if (persist) { try { localStorage.setItem(THEME_KEY, theme); } catch { /* ignore */ } }
}

$("themeToggle").addEventListener("click", () => {
  applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
});
applyTheme(document.documentElement.dataset.theme === "light" ? "light" : "dark", false);

/* ---------- Toolbar / ADR / export ---------- */
$("gradeFilter").addEventListener("change", render);
$("clearFilter").addEventListener("click", () => { $("gradeFilter").value = "all"; render(); });
$("resetSamples").addEventListener("click", () => {
  integrations = structuredClone(SAMPLE_INTEGRATIONS);
  flowId = integrations[0].id; activeStation = 0; orbitAngle = 0;
  $("gradeFilter").value = "all"; save(); render(); renderFlow();
  setStatus("Fictional samples restored.");
});
$("copySummary").addEventListener("click", () => copyText(summaryText(integrations), "Summary copied to clipboard."));
$("copyAdr").addEventListener("click", () => copyText($("adrOutput").value, "ADR copied to clipboard."));
$("clearAdr").addEventListener("click", () => { $("adrOutput").value = ""; setStatus("ADR cleared."); });
$("exportCsv").addEventListener("click", () => {
  const blob = new Blob([toCSV(integrations)], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url; link.download = "btp-integration-guardrail.csv";
  document.body.appendChild(link); link.click(); link.remove();
  URL.revokeObjectURL(url);
  setStatus("CSV exported.");
});

/* ---------- Flow controls: tour, zoom, flat, drag-orbit ---------- */
$("flowSelect").addEventListener("change", (e) => {
  flowId = e.target.value; activeStation = 0; orbitAngle = 0; renderFlow();
});
$("tourNext").addEventListener("click", () => goToStation(activeStation + 1));
$("tourPrev").addEventListener("click", () => goToStation(activeStation - 1));
$("zoomIn").addEventListener("click", () => { zoom = Math.min(1.4, Math.round((zoom + 0.15) * 100) / 100); applyOrbit(); });
$("zoomOut").addEventListener("click", () => { zoom = Math.max(0.7, Math.round((zoom - 0.15) * 100) / 100); applyOrbit(); });

function setFlat(flat) {
  $("scene").classList.toggle("flat", flat);
  $("flatToggle").setAttribute("aria-pressed", String(flat));
  $("flatToggle").textContent = flat ? "3D view" : "Flat view";
  if (!flat) { layoutStations(); applyOrbit(); }
}
$("flatToggle").addEventListener("click", () =>
  setFlat(!$("scene").classList.contains("flat")));

// Reduced motion or a low-power / data-saver device starts flat; the
// station list and tour still carry the full walkthrough.
const lowPower = Boolean(
  window.matchMedia("(prefers-reduced-motion: reduce)").matches
  || navigator.connection?.saveData
  || (navigator.deviceMemory && navigator.deviceMemory <= 2)
  || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2),
);
if (lowPower) setFlat(true);

let dragX = null;
$("scene").addEventListener("pointerdown", (e) => {
  if ($("scene").classList.contains("flat")) return;
  dragX = e.clientX;
  $("orbit").style.transition = "none";
  $("scene").setPointerCapture(e.pointerId);
});
$("scene").addEventListener("pointermove", (e) => {
  if (dragX === null) return;
  orbitAngle += (e.clientX - dragX) * 0.4;
  dragX = e.clientX;
  applyOrbit();
});
const endDrag = () => { dragX = null; $("orbit").style.transition = ""; };
$("scene").addEventListener("pointerup", endDrag);
$("scene").addEventListener("pointercancel", endDrag);
window.addEventListener("resize", layoutStations);

/* ---------- Volume clamp illustration ---------- */
function showClamp(raw) {
  const result = clampVolume(raw);
  $("clampNote").textContent = raw === "" ? "" : result.message;
  return result;
}
$("f-volumePerDay").addEventListener("input", (e) => showClamp(e.target.value));
document.querySelectorAll("[data-volume-example]").forEach((btn) =>
  btn.addEventListener("click", () => {
    $("f-volumePerDay").value = btn.dataset.volumeExample;
    showClamp(btn.dataset.volumeExample);
    $("f-volumePerDay").focus();
  }));

/* ---------- Add form ---------- */
$("addForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.target;
  const input = {
    name: $("f-name").value, pattern: $("f-pattern").value,
    source: $("f-source").value, target: $("f-target").value,
    sensitivity: $("f-sensitivity").value, auth: $("f-auth").value,
    volumePerDay: $("f-volumePerDay").value,
    errorHandling: $("f-errorHandling").value, monitoring: $("f-monitoring").value,
    idempotency: $("f-idempotency").value, retry: $("f-retry").value,
    containsPII: $("f-containsPII").checked,
  };
  const { valid, errors, volume } = validateIntegration(input);
  for (const field of ["name", "pattern", "source", "target", "sensitivity", "auth", "volumePerDay", "errorHandling", "monitoring", "idempotency", "retry", "containsPII"]) {
    const errorEl = $(`e-${field}`);
    const inputEl = $(`f-${field}`);
    if (errors[field]) {
      errorEl.textContent = errors[field]; errorEl.hidden = false;
      inputEl.setAttribute("aria-invalid", "true");
      inputEl.setAttribute("aria-describedby", field === "volumePerDay" ? "volumeHint e-volumePerDay" : `e-${field}`);
    } else {
      errorEl.textContent = ""; errorEl.hidden = true;
      inputEl.removeAttribute("aria-invalid");
      if (field === "volumePerDay") inputEl.setAttribute("aria-describedby", "volumeHint");
      else inputEl.removeAttribute("aria-describedby");
    }
  }
  if (!valid) {
    setStatus("Please fix the highlighted fields.");
    const first = Object.keys(errors)[0];
    $(`f-${first}`)?.focus();
    return;
  }
  const item = normaliseIntegration(input, `integration-${Date.now()}`);
  integrations = [item, ...integrations];
  flowId = item.id; activeStation = 0; orbitAngle = 0;
  $("gradeFilter").value = "all";
  save(); render(); renderFlow(); form.reset();
  const a = assessIntegration(item);
  $("clampNote").textContent = volume.clamped ? volume.message : "";
  setStatus(`Added “${item.name}”: ${a.score}/100, grade ${a.grade}, ${a.gaps.length} gap(s).${volume.clamped ? ` ${volume.message}` : ""}`);
});

save();
render();
renderFlow();
