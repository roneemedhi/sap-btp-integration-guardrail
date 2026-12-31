import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_VOLUME, SAMPLE_INTEGRATIONS, assessIntegration, clampVolume, flowStations,
  generateADR, labelFor, normaliseIntegration, sanitiseIntegrations,
  summarise, validateIntegration,
} from "../assets/logic.js";

const strong = { ...SAMPLE_INTEGRATIONS[0] };
const weak = { ...SAMPLE_INTEGRATIONS[4] };

test("volume clamp: 0 and 1,000,000 pass through exactly", () => {
  assert.equal(clampVolume(0).value, 0);
  assert.equal(clampVolume(0).clamped, false);
  assert.match(clampVolume(0).message, /dormant/);
  assert.equal(clampVolume(1000000).value, MAX_VOLUME);
  assert.equal(clampVolume("1000000").clamped, false);
  assert.equal(clampVolume(1).value, 1);
  assert.equal(clampVolume(999999).value, 999999);
});

test("volume clamp: negatives and extremes clamp with an explanation", () => {
  for (const raw of [-1, -50, -1000000, -Infinity]) {
    const r = clampVolume(raw);
    assert.equal(r.value, 0, String(raw));
    assert.equal(r.clamped, true);
    assert.match(r.message, /clamped to 0/);
  }
  for (const raw of [1000001, 999999999, 1e21, Infinity]) {
    const r = clampVolume(raw);
    assert.equal(r.value, MAX_VOLUME, String(raw));
    assert.equal(r.clamped, true);
    assert.match(r.message, /clamped to 1,000,000/);
  }
  assert.equal(clampVolume(12.6).value, 13);
  assert.match(clampVolume(12.6).message, /rounded/);
});

test("volume clamp: empty and non-numeric are the only hard errors", () => {
  for (const raw of ["", "  ", null, undefined, "abc", NaN]) {
    assert.equal(clampVolume(raw).value, null, String(raw));
  }
  assert.equal(validateIntegration({ ...strong, volumePerDay: "" }).valid, false);
  assert.equal(validateIntegration({ ...strong, volumePerDay: -50 }).valid, true);
  assert.equal(validateIntegration({ ...strong, volumePerDay: 999999999 }).valid, true);
  assert.equal(normaliseIntegration({ ...strong, volumePerDay: -50 }).volumePerDay, 0);
  assert.equal(normaliseIntegration({ ...strong, volumePerDay: 999999999 }).volumePerDay, MAX_VOLUME);
});

test("assessment never produces NaN or out-of-range scores at extremes", () => {
  for (const volumePerDay of [-1e9, 0, 1, 1000000, 1e12, Infinity, NaN]) {
    const a = assessIntegration({ ...weak, volumePerDay });
    assert.ok(Number.isFinite(a.score) && a.score >= 0 && a.score <= 100, String(volumePerDay));
  }
  assert.equal(summarise([]).averageScore, 0);
});

test("sanitise repairs corrupt stored entries instead of crashing", () => {
  assert.equal(sanitiseIntegrations("nope"), null);
  assert.deepEqual(sanitiseIntegrations([null, 42, {}]), []);
  const [item] = sanitiseIntegrations([{ id: "x", name: "Odd", pattern: "smoke", auth: "hope", volumePerDay: -9 }]);
  assert.equal(item.pattern, "api");
  assert.equal(item.auth, "none");
  assert.equal(item.volumePerDay, 0);
  const dupes = sanitiseIntegrations([{ ...strong }, { ...strong }]);
  assert.equal(dupes.length, 1);
});

test("flow stations: six, ordered, state reflects the integration", () => {
  const good = flowStations(strong);
  assert.equal(good.length, 6);
  assert.deepEqual(good.map((s) => s.id), ["source", "auth", "data", "resilience", "monitoring", "target"]);
  assert.equal(good[1].status, "pass");
  const bad = flowStations(weak);
  assert.equal(bad[1].status, "fail");
  assert.equal(bad[4].status, "fail");
  assert.ok(bad.every((s) => s.title && s.detail));
});

test("labels are context-aware and ADR survives a bad date", () => {
  assert.equal(labelFor("basic", "monitoring"), "Basic");
  assert.equal(labelFor("basic"), "Basic auth");
  assert.match(generateADR(strong, "not-a-date"), /# ADR: Order Status API/);
});
