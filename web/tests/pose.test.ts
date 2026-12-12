import test from "node:test";
import assert from "node:assert/strict";
import { poseChecks, poseMoments } from "../src/lib/pose.ts";

const base = { t: 12, skill: "saque", label: "Técnica", frames: 8, image: null };

test("poseChecks: saque com braço estendido e joelho flexionado é bom", () => {
  const c = poseChecks({ ...base, knee_flex_deg: 35, arm_ext_deg: 168, contact_above_head: true });
  assert.deepEqual(c.map((x) => x.ok), [true, true]);
  assert.match(c[0].detail, /168°/);
});

test("poseChecks: braço dobrado, contato baixo e perna esticada pedem atenção", () => {
  const c = poseChecks({ ...base, knee_flex_deg: 8, arm_ext_deg: 120, contact_above_head: false });
  assert.deepEqual(c.map((x) => x.ok), [false, false, false]);
});

test("poseChecks: sem medida, sem item; poseMoments ignora métrica indisponível", () => {
  assert.deepEqual(poseChecks({ ...base, skill: "defesa", knee_flex_deg: null, arm_ext_deg: null, contact_above_head: null }), []);
  assert.deepEqual(poseMoments({ status: "unavailable" }), []);
  assert.equal(poseMoments({ status: "calculated", data: { moments: [{ ...base, knee_flex_deg: 1, arm_ext_deg: null, contact_above_head: null }] } }).length, 1);
});
