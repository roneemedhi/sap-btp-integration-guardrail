// Pure logic for SAP BTP Integration Guardrail (fictional portfolio demo).
// Batch 2 revamp: volume clamping with explanations, storage sanitisation,
// flow-station states for the 3D walkthrough, context-aware labels.
export const PATTERNS = ["api", "event", "file"];
export const SENSITIVITIES = ["public", "internal", "confidential", "restricted"];
export const AUTH_METHODS = ["oauth2", "mtls", "api-key", "basic", "none"];
export const ERROR_HANDLING = ["dead-letter-queue", "alerting", "logging", "none"];
export const MONITORING = ["dashboards-alerts", "basic", "none"];
export const IDEMPOTENCY = ["yes", "partial", "no"];
export const RETRY = ["exponential-backoff", "fixed", "unbounded", "none"];
export const GRADES = ["A", "B", "C", "D", "F"];
export const MAX_VOLUME = 1000000;

export const SAMPLE_INTEGRATIONS = [
  { id: "sample-1", name: "Order Status API", pattern: "api", source: "Fictional Web Shop", target: "Fictional Order Hub", sensitivity: "confidential", auth: "oauth2", volumePerDay: 42000, errorHandling: "dead-letter-queue", monitoring: "dashboards-alerts", idempotency: "yes", retry: "exponential-backoff", containsPII: true },
  { id: "sample-2", name: "Stock Level Events", pattern: "event", source: "Fictional Warehouse App", target: "Fictional Inventory Service", sensitivity: "internal", auth: "mtls", volumePerDay: 180000, errorHandling: "alerting", monitoring: "dashboards-alerts", idempotency: "yes", retry: "exponential-backoff", containsPII: false },
  { id: "sample-3", name: "Supplier Invoice Files", pattern: "file", source: "Fictional Supplier Portal", target: "Fictional Finance Inbox", sensitivity: "confidential", auth: "api-key", volumePerDay: 900, errorHandling: "logging", monitoring: "basic", idempotency: "partial", retry: "fixed", containsPII: true },
  { id: "sample-4", name: "Customer Address Sync", pattern: "api", source: "Fictional CRM Sandbox", target: "Fictional Master Data Service", sensitivity: "restricted", auth: "basic", volumePerDay: 6000, errorHandling: "logging", monitoring: "basic", idempotency: "no", retry: "fixed", containsPII: true },
  { id: "sample-5", name: "Legacy Price Feed", pattern: "file", source: "Fictional Legacy Export", target: "Fictional Pricing Cache", sensitivity: "internal", auth: "none", volumePerDay: 250000, errorHandling: "none", monitoring: "none", idempotency: "no", retry: "unbounded", containsPII: false },
  { id: "sample-6", name: "Shipment Tracking Events", pattern: "event", source: "Fictional Carrier Simulator", target: "Fictional Delivery Tracker", sensitivity: "internal", auth: "oauth2", volumePerDay: 75000, errorHandling: "dead-letter-queue", monitoring: "basic", idempotency: "partial", retry: "exponential-backoff", containsPII: false },
];

const AUTH_POINTS = { oauth2: 25, mtls: 25, "api-key": 15, basic: 7, none: 0 };
const ERROR_POINTS = { "dead-letter-queue": 20, alerting: 14, logging: 8, none: 0 };
const MONITORING_POINTS = { "dashboards-alerts": 20, basic: 11, none: 0 };
const IDEMPOTENCY_POINTS = { yes: 15, partial: 7, no: 0 };
const RETRY_POINTS = { "exponential-backoff": 20, fixed: 11, unbounded: 4, none: 0 };
const fmt = (n) => Number(n).toLocaleString("en-GB");

/**
 * Clamp a daily volume into 0..1,000,000 and explain any adjustment.
 * Empty / non-numeric input is the only hard error; every numeric extreme
 * (negative, zero, fractional, huge, Infinity) lands on a safe value.
 */
export function clampVolume(raw) {
  if (raw === "" || raw === null || raw === undefined || (typeof raw === "string" && !raw.trim())) {
    return { value: null, clamped: false, message: "Enter a volume: a whole number from 0 to 1,000,000 messages per day." };
  }
  const n = Number(raw);
  if (Number.isNaN(n)) {
    return { value: null, clamped: false, message: "Volume must be a number from 0 to 1,000,000 messages per day." };
  }
  if (n === Infinity || n > MAX_VOLUME) {
    return { value: MAX_VOLUME, clamped: true, message: `Volume clamped to 1,000,000 per day, the top of this demo's range. You entered ${n === Infinity ? "an unbounded value" : fmt(Math.round(n))}; anything above 1,000,000 is assessed as 1,000,000.` };
  }
  if (n === -Infinity || n < 0) {
    return { value: 0, clamped: true, message: `Volume clamped to 0 per day. A negative volume (${n === -Infinity ? "unbounded below zero" : fmt(n)}) cannot happen, so it is assessed as no traffic.` };
  }
  if (!Number.isInteger(n)) {
    const rounded = Math.round(n);
    return { value: rounded, clamped: true, message: `Volume rounded to ${fmt(rounded)} per day. Messages are whole, so ${n} is assessed as ${fmt(rounded)}.` };
  }
  if (n === 0) {
    return { value: 0, clamped: false, message: "0 per day is valid: a dormant interface. It is assessed with no traffic, so volume-based penalties cannot trigger." };
  }
  return { value: n, clamped: false, message: `${fmt(n)} per day is inside the 0 to 1,000,000 range, so it is assessed exactly as entered.` };
}

export function gradeForScore(score) {
  const s = Number(score);
  if (!Number.isFinite(s)) return "F";
  if (s >= 85) return "A";
  if (s >= 70) return "B";
  if (s >= 55) return "C";
  if (s >= 40) return "D";
  return "F";
}

export function validateIntegration(input = {}) {
  const errors = {};
  const name = String(input.name ?? "").trim();
  if (name.length < 3) errors.name = "Enter a name of at least 3 characters.";
  if (!PATTERNS.includes(input.pattern)) errors.pattern = "Choose a pattern: API, event or file.";
  if (!String(input.source ?? "").trim()) errors.source = "Enter a source system.";
  if (!String(input.target ?? "").trim()) errors.target = "Enter a target system.";
  if (String(input.source ?? "").trim() && String(input.source).trim().toLowerCase() === String(input.target ?? "").trim().toLowerCase())
    errors.target = "Source and target should be different systems.";
  if (!SENSITIVITIES.includes(input.sensitivity)) errors.sensitivity = "Choose a data sensitivity.";
  if (!AUTH_METHODS.includes(input.auth)) errors.auth = "Choose an authentication method.";
  const volume = clampVolume(input.volumePerDay);
  if (volume.value === null) errors.volumePerDay = volume.message;
  if (!ERROR_HANDLING.includes(input.errorHandling)) errors.errorHandling = "Choose an error-handling approach.";
  if (!MONITORING.includes(input.monitoring)) errors.monitoring = "Choose a monitoring approach.";
  if (!IDEMPOTENCY.includes(input.idempotency)) errors.idempotency = "Choose an idempotency position.";
  if (!RETRY.includes(input.retry)) errors.retry = "Choose a retry strategy.";
  if (typeof input.containsPII !== "boolean") errors.containsPII = "State whether the payload contains personal data.";
  return { valid: Object.keys(errors).length === 0, errors, volume };
}

export function normaliseIntegration(input = {}, id) {
  const volume = clampVolume(input.volumePerDay);
  return {
    id: id || input.id || `integration-${Date.now()}`,
    name: String(input.name ?? "").trim(),
    pattern: input.pattern,
    source: String(input.source ?? "").trim(),
    target: String(input.target ?? "").trim(),
    sensitivity: input.sensitivity,
    auth: input.auth,
    volumePerDay: volume.value ?? 0,
    errorHandling: input.errorHandling,
    monitoring: input.monitoring,
    idempotency: input.idempotency,
    retry: input.retry,
    containsPII: Boolean(input.containsPII),
  };
}

/** Drop or repair anything unexpected coming back from local storage. */
export function sanitiseIntegrations(list) {
  if (!Array.isArray(list)) return null;
  const clean = [];
  const seen = new Set();
  for (const raw of list) {
    if (!raw || typeof raw !== "object") continue;
    const item = normaliseIntegration(raw, typeof raw.id === "string" && raw.id ? raw.id : undefined);
    if (!item.name || seen.has(item.id)) continue;
    if (!PATTERNS.includes(item.pattern)) item.pattern = "api";
    if (!SENSITIVITIES.includes(item.sensitivity)) item.sensitivity = "internal";
    if (!AUTH_METHODS.includes(item.auth)) item.auth = "none";
    if (!ERROR_HANDLING.includes(item.errorHandling)) item.errorHandling = "none";
    if (!MONITORING.includes(item.monitoring)) item.monitoring = "none";
    if (!IDEMPOTENCY.includes(item.idempotency)) item.idempotency = "no";
    if (!RETRY.includes(item.retry)) item.retry = "none";
    if (!item.source) item.source = "Fictional source";
    if (!item.target) item.target = "Fictional target";
    seen.add(item.id);
    clean.push(item);
  }
  return clean;
}

export function controlGaps(item) {
  const gaps = [];
  const add = (severity, code, title, detail, recommendation) => gaps.push({ severity, code, title, detail, recommendation });
  const sensitive = ["confidential", "restricted"].includes(item.sensitivity);
  const volume = clampVolume(item.volumePerDay).value ?? 0;
  if (item.auth === "none") add("critical", "AUTH-NONE", "No authentication", "The interface accepts calls without proving who is calling.", "Require OAuth 2.0 or mutual TLS and reject unauthenticated calls.");
  else if (item.auth === "basic") add(sensitive || item.containsPII ? "high" : "medium", "AUTH-BASIC", "Basic authentication only", "Reusable passwords are a weak fit for system-to-system traffic.", "Move to OAuth 2.0 client credentials or mutual TLS with rotated certificates.");
  else if (item.auth === "api-key") add(sensitive || item.containsPII ? "high" : "medium", "AUTH-APIKEY", "Static API key", "A shared static key gives no caller identity and is hard to revoke per consumer.", "Prefer OAuth 2.0 or mutual TLS; if a key remains, scope it, rotate it and store it in a vault.");
  if (item.containsPII && ["none", "basic", "api-key"].includes(item.auth))
    add("critical", "PII-WEAK-AUTH", "Personal data behind weak authentication", "The payload contains personal data but the auth control is not strong enough for it.", "Strengthen authentication, minimise fields, and record a lawful basis and retention period before go-live.");
  if (item.sensitivity === "restricted" && item.auth !== "oauth2" && item.auth !== "mtls")
    add("critical", "RESTRICTED-DATA", "Restricted data without strong auth", "Restricted data needs the strongest available caller verification.", "Use OAuth 2.0 or mutual TLS, encrypt in transit, and restrict network paths.");
  if (item.errorHandling === "none") add("high", "ERROR-NONE", "No error handling", "Failures would be lost silently with no queue to replay from.", "Add a dead-letter queue with replay, alerting and a named owner.");
  else if (item.errorHandling === "logging") add("medium", "ERROR-LOGGING", "Errors only logged", "Logs alone do not guarantee failed messages are recovered.", "Route failures to a dead-letter queue and alert on depth and age.");
  if (item.monitoring === "none") add(volume >= 50000 ? "high" : "medium", "MONITORING-NONE", "No monitoring", "Nobody would notice a stalled or failing interface.", "Add dashboards and alerts for throughput, errors, latency and queue depth.");
  else if (item.monitoring === "basic") add("low", "MONITORING-BASIC", "Basic monitoring only", "Basic checks may miss slow degradation and backlog growth.", "Add alert thresholds, runbooks and an on-call owner.");
  if (item.idempotency === "no") add(item.pattern === "event" ? "high" : "medium", "IDEMPOTENCY-NONE", "Not idempotent", "A redelivered message could create duplicates or double-post.", "Use idempotency keys or deduplication on a stable business key.");
  else if (item.idempotency === "partial") add("low", "IDEMPOTENCY-PARTIAL", "Partial idempotency", "Some paths are protected against duplicates, others are not.", "Extend deduplication to every write path and test redelivery.");
  if (item.retry === "none") add("medium", "RETRY-NONE", "No retry strategy", "Transient failures become permanent without a retry.", "Retry transient failures with exponential backoff and jitter, capped attempts.");
  else if (item.retry === "unbounded") add("high", "RETRY-UNBOUNDED", "Unbounded retries", "Endless retries can overwhelm the target and mask real outages.", "Cap attempts, back off exponentially, and dead-letter after the cap.");
  else if (item.retry === "fixed") add("low", "RETRY-FIXED", "Fixed-interval retries", "Fixed retries can synchronise into retry storms.", "Use exponential backoff with jitter and a circuit breaker.");
  if (volume >= 100000 && item.monitoring !== "dashboards-alerts")
    add("high", "VOLUME-OBSERVABILITY", "High volume, thin observability", "At this volume a small failure rate is a large absolute number of lost messages.", "Add full dashboards, alerts and capacity headroom checks before scaling.");
  if (item.pattern === "file" && sensitive && item.auth === "none")
    add("high", "FILE-EXPOSURE", "Sensitive file transfer without auth", "Files at rest in a drop location are easy to copy unnoticed.", "Use authenticated transfer, encryption, checksums and automatic expiry.");
  const order = { critical: 0, high: 1, medium: 2, low: 3 };
  return gaps.sort((a, b) => order[a.severity] - order[b.severity]);
}

export function assessIntegration(item) {
  const breakdown = [
    { label: "Authentication", points: AUTH_POINTS[item.auth] ?? 0, max: 25 },
    { label: "Error handling", points: ERROR_POINTS[item.errorHandling] ?? 0, max: 20 },
    { label: "Monitoring", points: MONITORING_POINTS[item.monitoring] ?? 0, max: 20 },
    { label: "Idempotency", points: IDEMPOTENCY_POINTS[item.idempotency] ?? 0, max: 15 },
    { label: "Retry strategy", points: RETRY_POINTS[item.retry] ?? 0, max: 20 },
  ];
  let score = breakdown.reduce((sum, part) => sum + part.points, 0);
  const penalties = [];
  const volume = clampVolume(item.volumePerDay).value ?? 0;
  if (item.containsPII && ["none", "basic"].includes(item.auth)) { score -= 10; penalties.push("Personal data with weak authentication: −10"); }
  if (item.sensitivity === "restricted" && !["oauth2", "mtls"].includes(item.auth)) { score -= 8; penalties.push("Restricted data without strong auth: −8"); }
  if (volume >= 100000 && item.monitoring === "none") { score -= 6; penalties.push("High volume with no monitoring: −6"); }
  score = Math.max(0, Math.min(100, Math.round(score)));
  const gaps = controlGaps(item);
  return { score, grade: gradeForScore(score), breakdown, penalties, gaps };
}

/**
 * Six stations for the integration-flow walkthrough. Each carries a
 * pass / warn / fail state derived from the chosen integration, so the
 * 3D scene, the flat fallback and the guided tour all tell one story.
 */
export function flowStations(item) {
  const volume = clampVolume(item.volumePerDay).value ?? 0;
  const strongAuth = ["oauth2", "mtls"].includes(item.auth);
  const sensitive = ["confidential", "restricted"].includes(item.sensitivity);
  const resilience = [item.errorHandling, item.retry, item.idempotency];
  return [
    {
      id: "source", title: "Source system", status: "pass",
      detail: `${item.source} sends ${labelFor(item.pattern)} traffic, about ${fmt(volume)} messages a day.`,
    },
    {
      id: "auth", title: "Authentication gate",
      status: strongAuth ? "pass" : item.auth === "none" ? "fail" : "warn",
      detail: strongAuth
        ? `${labelFor(item.auth)} proves the caller on every message.`
        : item.auth === "none"
          ? "No authentication: anyone who can reach the interface can call it."
          : `${labelFor(item.auth)} is a weak fit for system-to-system traffic; OAuth 2.0 or mutual TLS is the guardrail.`,
    },
    {
      id: "data", title: "Data guardrail",
      status: (item.containsPII || sensitive) && !strongAuth ? "fail" : sensitive || item.containsPII ? "warn" : "pass",
      detail: `${labelFor(item.sensitivity)} data${item.containsPII ? ", including personal data" : ", no personal data"}. ${sensitive || item.containsPII ? "Sensitive payloads need strong auth, minimised fields and a retention rule." : "Low sensitivity keeps the control burden light."}`,
    },
    {
      id: "resilience", title: "Failure handling",
      status: resilience.includes("none") || item.retry === "unbounded" ? "fail"
        : item.errorHandling === "dead-letter-queue" && item.retry === "exponential-backoff" && item.idempotency === "yes" ? "pass" : "warn",
      detail: `${labelFor(item.errorHandling)} for errors, ${labelFor(item.retry).toLowerCase()} retries, idempotency: ${labelFor(item.idempotency).toLowerCase()}. Failures should dead-letter, back off and never double-post.`,
    },
    {
      id: "monitoring", title: "Monitoring",
      status: item.monitoring === "dashboards-alerts" ? "pass" : item.monitoring === "basic" ? "warn" : "fail",
      detail: item.monitoring === "none"
        ? `No monitoring at ${fmt(volume)} messages a day: a stall would go unnoticed.`
        : `${labelFor(item.monitoring, "monitoring")} monitoring watches throughput, errors and queue depth.`,
    },
    {
      id: "target", title: "Target system", status: "pass",
      detail: `${item.target} receives the flow. Overall guardrail score ${assessIntegration(item).score}/100, grade ${assessIntegration(item).grade}.`,
    },
  ];
}

export function filterByGrade(list, grade) {
  if (!grade || grade === "all") return [...list];
  return list.filter((item) => assessIntegration(item).grade === grade);
}

export function summarise(list) {
  const assessed = list.map((item) => ({ item, ...assessIntegration(item) }));
  const byGrade = Object.fromEntries(GRADES.map((g) => [g, 0]));
  assessed.forEach((a) => { byGrade[a.grade] += 1; });
  const averageScore = assessed.length ? Math.round(assessed.reduce((s, a) => s + a.score, 0) / assessed.length) : 0;
  const criticalGaps = assessed.reduce((s, a) => s + a.gaps.filter((g) => g.severity === "critical").length, 0);
  const highGaps = assessed.reduce((s, a) => s + a.gaps.filter((g) => g.severity === "high").length, 0);
  return { total: list.length, averageScore, byGrade, criticalGaps, highGaps };
}

export function summaryText(list) {
  const s = summarise(list);
  const lines = [
    "SAP BTP Integration Guardrail — summary (fictional portfolio demo, not affiliated with SAP)",
    `Integrations assessed: ${s.total}`,
    `Average guardrail score: ${s.averageScore}/100`,
    `Grades: A ${s.byGrade.A} · B ${s.byGrade.B} · C ${s.byGrade.C} · D ${s.byGrade.D} · F ${s.byGrade.F}`,
    `Open critical gaps: ${s.criticalGaps} · Open high gaps: ${s.highGaps}`,
    "",
    ...list.map((item) => {
      const a = assessIntegration(item);
      return `- ${item.name} (${item.pattern}, ${item.source} → ${item.target}): ${a.score}/100, grade ${a.grade}, ${a.gaps.length} gap(s)`;
    }),
  ];
  return lines.join("\n");
}

export function generateADR(item, date = new Date()) {
  const a = assessIntegration(item);
  const status = a.grade === "A" || a.grade === "B" ? "Accepted with guardrails" : "Proposed — remediation required before go-live";
  const parsed = date instanceof Date ? date : new Date(date);
  const iso = (Number.isNaN(parsed.getTime()) ? new Date() : parsed).toISOString().slice(0, 10);
  const volume = clampVolume(item.volumePerDay).value ?? 0;
  const gapLines = a.gaps.length
    ? a.gaps.map((g) => `- [${g.severity.toUpperCase()}] ${g.title}: ${g.recommendation}`).join("\n")
    : "- No control gaps identified by this guardrail check.";
  return [
    `# ADR: ${item.name}`,
    "",
    `Date: ${iso}`,
    `Status: ${status}`,
    `Guardrail score: ${a.score}/100 (grade ${a.grade})`,
    "",
    "## Context",
    `${item.source} integrates with ${item.target} using a ${item.pattern} pattern, at about ${fmt(volume)} messages per day. Data sensitivity is ${item.sensitivity}${item.containsPII ? " and the payload contains personal data" : " and the payload contains no personal data"}.`,
    "",
    "## Decision",
    `Proceed with the ${item.pattern} pattern using ${item.auth} authentication, ${item.errorHandling} error handling, ${item.monitoring} monitoring, ${item.idempotency} idempotency and ${item.retry} retries, subject to closing the gaps below.`,
    "",
    "## Control gaps to close",
    gapLines,
    "",
    "## Consequences",
    "- Positive: a documented, reviewable integration decision with explicit controls.",
    "- Negative: remediation work may delay go-live; monitoring and dead-letter operations need an owner.",
    "- Follow-up: re-run this guardrail assessment after remediation and update this ADR.",
    "",
    "_Generated by SAP BTP Integration Guardrail, an independent portfolio demo with fictional data. Not affiliated with SAP._",
  ].join("\n");
}

function csvCell(value) {
  const text = String(value ?? "");
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCSV(list) {
  const header = ["name", "pattern", "source", "target", "sensitivity", "auth", "volumePerDay", "errorHandling", "monitoring", "idempotency", "retry", "containsPII", "score", "grade", "gapCount", "criticalGaps"];
  const rows = list.map((item) => {
    const a = assessIntegration(item);
    return [item.name, item.pattern, item.source, item.target, item.sensitivity, item.auth, clampVolume(item.volumePerDay).value ?? 0, item.errorHandling, item.monitoring, item.idempotency, item.retry, item.containsPII ? "yes" : "no", a.score, a.grade, a.gaps.length, a.gaps.filter((g) => g.severity === "critical").length].map(csvCell).join(",");
  });
  return [header.join(","), ...rows].join("\n") + "\n";
}

export function labelFor(value, context) {
  if (value === "basic") return context === "monitoring" ? "Basic" : "Basic auth";
  if (value === "none") return context === "monitoring" || context === "errorHandling" ? "None" : "None";
  const labels = {
    api: "API", event: "Event", file: "File",
    public: "Public", internal: "Internal", confidential: "Confidential", restricted: "Restricted",
    oauth2: "OAuth 2.0", mtls: "Mutual TLS", "api-key": "API key",
    "dead-letter-queue": "Dead-letter queue", alerting: "Alerting", logging: "Logging only",
    "dashboards-alerts": "Dashboards + alerts",
    yes: "Yes", partial: "Partial", no: "No",
    "exponential-backoff": "Exponential backoff", fixed: "Fixed interval", unbounded: "Unbounded",
  };
  return labels[value] ?? String(value ?? "");
}
