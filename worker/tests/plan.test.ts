import { test } from "node:test";
import assert from "node:assert/strict";
import { planFrameTimestamps } from "../src/plan.ts";
import { buildMetrics } from "../src/metrics.ts";

test("vídeo curto demais não gera quadros", () => {
  assert.deepEqual(planFrameTimestamps(2.5, 12), []);
  assert.deepEqual(planFrameTimestamps(NaN, 12), []);
  assert.deepEqual(planFrameTimestamps(60, 0), []);
});

test("quadros uniformes e dentro da duração", () => {
  const t = planFrameTimestamps(120, 12);
  assert.equal(t.length, 12);
  assert.ok(t.every((x, i) => x > 0 && x < 120 && (i === 0 || x > t[i - 1])));
  assert.equal(t[0], 5);
});

test("respeita o mínimo de 2 s por quadro", () => {
  assert.equal(planFrameTimestamps(10, 12).length, 5);
  assert.equal(planFrameTimestamps(3, 12).length, 1);
});

test("métricas: só duração e quadros são calculadas; o resto é indisponível", () => {
  const m = buildMetrics({ durationSeconds: 61.4, framesAnalyzed: 12 });
  const calculated = Object.entries(m).filter(([, v]) => v.status === "calculated").map(([k]) => k);
  assert.deepEqual(calculated, ["video_duration_seconds", "frames_analyzed"]);
  assert.equal(m.serve_speed_kmh.status, "unavailable");
});
