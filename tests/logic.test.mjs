import test from "node:test";
import assert from "node:assert/strict";
import {
  SAMPLE_INTEGRATIONS, assessIntegration, controlGaps, filterByGrade,
  generateADR, gradeForScore, normaliseIntegration, summarise, summaryText,
  toCSV, validateIntegration,
} from "../assets/logic.js";

const strong = { ...SAMPLE_INTEGRATIONS[0] };
const weak = { ...SAMPLE_INTEGRATIONS[4] };

test("ships six fictional samples with unique ids", () => {
  assert.equal(SAMPLE_INTEGRATIONS.length, 6);
  assert.equal(new Set(SAMPLE_INTEGRATIONS.map((i) => i.id)).size, 6);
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
});

test("strong integration scores grade A with no gaps", () => {
  const a = assessIntegration(strong);
  assert.equal(a.score, 100);
  assert.equal(a.grade, "A");
  assert.equal(a.gaps.length, 0);
});

test("weak integration scores low with critical and high gaps", () => {
  const a = assessIntegration(weak);
  assert.ok(a.score < 40);
  assert.equal(a.grade, "F");
  assert.ok(a.gaps.some((g) => g.severity === "critical" && g.code === "AUTH-NONE"));
  assert.ok(a.gaps.some((g) => g.code === "RETRY-UNBOUNDED"));
});

test("gaps are sorted critical first", () => {
  const order = { critical: 0, high: 1, medium: 2, low: 3 };
  const gaps = controlGaps(SAMPLE_INTEGRATIONS[3]);
  const ranks = gaps.map((g) => order[g.severity]);
  assert.deepEqual(ranks, [...ranks].sort((x, y) => x - y));
});

test("PII behind weak auth is penalised and flagged critical", () => {
  const item = { ...strong, auth: "basic" };
  const a = assessIntegration(item);
  assert.ok(a.penalties.some((p) => p.includes("Personal data")));
  assert.ok(a.gaps.some((g) => g.code === "PII-WEAK-AUTH" && g.severity === "critical"));
  assert.ok(a.score < assessIntegration(strong).score);
});

test("validation accepts a complete integration", () => {
  assert.equal(validateIntegration(strong).valid, true);
});

test("validation rejects short name, same source/target and bad volume", () => {
  const result = validateIntegration({ ...strong, name: "ab", target: strong.source, volumePerDay: -5 });
  assert.equal(result.valid, false);
  assert.ok(result.errors.name);
  assert.ok(result.errors.target);
  assert.ok(result.errors.volumePerDay);
});

test("validation rejects unknown enum values and non-boolean PII", () => {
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

test("filterByGrade returns only matching grade and all for 'all'", () => {
  assert.equal(filterByGrade(SAMPLE_INTEGRATIONS, "all").length, 6);
  const aOnly = filterByGrade(SAMPLE_INTEGRATIONS, "A");
  assert.ok(aOnly.length >= 1);
  assert.ok(aOnly.every((i) => assessIntegration(i).grade === "A"));
});

test("summary counts grades, average and critical gaps", () => {
  const s = summarise(SAMPLE_INTEGRATIONS);
  assert.equal(s.total, 6);
  assert.equal(Object.values(s.byGrade).reduce((x, y) => x + y, 0), 6);
  assert.ok(s.averageScore > 0 && s.averageScore <= 100);
  assert.ok(s.criticalGaps >= 1);
  assert.equal(summarise([]).averageScore, 0);
});

test("summary text mentions disclaimer and each integration", () => {
  const text = summaryText(SAMPLE_INTEGRATIONS);
  assert.match(text, /not affiliated with SAP/i);
  for (const item of SAMPLE_INTEGRATIONS) assert.ok(text.includes(item.name));
});

test("ADR contains decision, gaps and disclaimer", () => {
  const adr = generateADR(weak, new Date("2026-12-30T00:00:00Z"));
  assert.match(adr, /# ADR: Legacy Price Feed/);
  assert.match(adr, /2026-12-30/);
  assert.match(adr, /remediation required/i);
  assert.match(adr, /Not affiliated with SAP/);
  assert.match(generateADR(strong), /Accepted with guardrails/);
});

test("CSV has header, one row per integration and escapes commas", () => {
  const csv = toCSV([{ ...strong, name: 'Orders, "urgent"' }, weak]);
  const lines = csv.trim().split("\n");
  assert.equal(lines.length, 3);
  assert.match(lines[0], /^name,pattern,source,target/);
  assert.ok(lines[1].includes('"Orders, ""urgent"""'));
  assert.ok(lines[1].endsWith(",100,A,0,0"));
});
