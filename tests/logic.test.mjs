import test from "node:test";
import assert from "node:assert/strict";
import {
  SAMPLE_INTEGRATIONS, assessIntegration, controlGaps, filterByGrade,
  generateADR, gradeForScore, normaliseIntegration, summarise, summaryText,
  toCSV, validateIntegration,
} from "../assets/logic.js";

const strong = { ...SAMPLE_INTEGRATIONS[0] };
const weak = { ...SAMPLE_INTEGRATIONS[4] };

test("six fictional samples, unique ids", () => {
  assert.equal(SAMPLE_INTEGRATIONS.length, 6);
  assert.equal(new Set(SAMPLE_INTEGRATIONS.map((i) => i.id)).size, 6);
  assert.ok(SAMPLE_INTEGRATIONS.every((i) => /Fictional/.test(i.source + i.target)));
});

test("grade boundaries", () => {
  assert.equal(gradeForScore(100), "A");
  assert.equal(gradeForScore(85), "A");
  assert.equal(gradeForScore(84), "B");
  assert.equal(gradeForScore(70), "B");
  assert.equal(gradeForScore(55), "C");
  assert.equal(gradeForScore(40), "D");
  assert.equal(gradeForScore(39), "F");
  assert.equal(gradeForScore(NaN), "F");
  assert.equal(gradeForScore(Infinity), "F");
});

test("strong sample scores 100, grade A, no gaps", () => {
  const a = assessIntegration(strong);
  assert.equal(a.score, 100);
  assert.equal(a.grade, "A");
  assert.equal(a.gaps.length, 0);
});

test("weak sample scores grade F with critical and high gaps", () => {
  const a = assessIntegration(weak);
  assert.ok(a.score < 40);
  assert.equal(a.grade, "F");
  assert.ok(a.gaps.some((g) => g.severity === "critical" && g.code === "AUTH-NONE"));
  assert.ok(a.gaps.some((g) => g.code === "RETRY-UNBOUNDED"));
});

test("gaps sorted critical first", () => {
  const order = { critical: 0, high: 1, medium: 2, low: 3 };
  const ranks = controlGaps(SAMPLE_INTEGRATIONS[3]).map((g) => order[g.severity]);
  assert.deepEqual(ranks, [...ranks].sort((x, y) => x - y));
});

test("personal data behind basic auth is penalised and critical", () => {
  const a = assessIntegration({ ...strong, auth: "basic" });
  assert.ok(a.penalties.some((p) => p.includes("Personal data")));
  assert.ok(a.gaps.some((g) => g.code === "PII-WEAK-AUTH" && g.severity === "critical"));
  assert.ok(a.score < 100);
});

test("validation accepts a complete integration", () => {
  assert.equal(validateIntegration(strong).valid, true);
});

test("validation rejects short name and identical source/target", () => {
  const result = validateIntegration({ ...strong, name: "ab", target: strong.source });
  assert.equal(result.valid, false);
  assert.ok(result.errors.name);
  assert.ok(result.errors.target);
});

test("volume extremes clamp with explanation instead of erroring", () => {
  const low = validateIntegration({ ...strong, volumePerDay: -5 });
  assert.equal(low.valid, true);
  assert.equal(low.volume.value, 0);
  assert.match(low.volume.message, /clamped to 0/);
  const high = validateIntegration({ ...strong, volumePerDay: 999999999 });
  assert.equal(high.valid, true);
  assert.equal(high.volume.value, 1000000);
  assert.equal(validateIntegration({ ...strong, volumePerDay: "" }).valid, false);
});

test("validation rejects unknown enums and non-boolean PII flag", () => {
  const result = validateIntegration({ ...strong, pattern: "smoke-signal", auth: "hope", containsPII: "yes" });
  assert.equal(result.valid, false);
  assert.ok(result.errors.pattern && result.errors.auth && result.errors.containsPII);
});

test("normalise trims text and coerces volume", () => {
  const item = normaliseIntegration({ ...strong, name: "  Orders  ", volumePerDay: "1200" }, "x1");
  assert.equal(item.id, "x1");
  assert.equal(item.name, "Orders");
  assert.equal(item.volumePerDay, 1200);
});

test("filterByGrade", () => {
  assert.equal(filterByGrade(SAMPLE_INTEGRATIONS, "all").length, 6);
  const aOnly = filterByGrade(SAMPLE_INTEGRATIONS, "A");
  assert.ok(aOnly.length >= 1);
  assert.ok(aOnly.every((i) => assessIntegration(i).grade === "A"));
});

test("summary counts", () => {
  const s = summarise(SAMPLE_INTEGRATIONS);
  assert.equal(s.total, 6);
  assert.equal(Object.values(s.byGrade).reduce((x, y) => x + y, 0), 6);
  assert.ok(s.averageScore > 0 && s.averageScore <= 100);
  assert.ok(s.criticalGaps >= 1);
  assert.equal(summarise([]).averageScore, 0);
});

test("summary text carries disclaimer and every name", () => {
  const text = summaryText(SAMPLE_INTEGRATIONS);
  assert.match(text, /not affiliated with SAP/i);
  for (const item of SAMPLE_INTEGRATIONS) assert.ok(text.includes(item.name));
});

test("ADR content and status", () => {
  const adr = generateADR(weak, new Date("2026-12-30T00:00:00Z"));
  assert.match(adr, /# ADR: Legacy Price Feed/);
  assert.match(adr, /2026-12-30/);
  assert.match(adr, /remediation required/i);
  assert.match(adr, /Not affiliated with SAP/);
  assert.match(generateADR(strong), /Accepted with guardrails/);
});

test("CSV header, rows and escaping", () => {
  const csv = toCSV([{ ...strong, name: 'Orders, "urgent"' }, weak]);
  const lines = csv.trim().split("\n");
  assert.equal(lines.length, 3);
  assert.match(lines[0], /^name,pattern,source,target/);
  assert.ok(lines[1].includes('"Orders, ""urgent"""'));
  assert.ok(lines[1].endsWith(",100,A,0,0"));
});
