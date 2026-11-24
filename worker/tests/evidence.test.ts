import { test } from "node:test";
import assert from "node:assert/strict";
import { withTimestamps } from "../src/evidence.ts";

const frames = [{ index: 1, timestamp: 5 }, { index: 2, timestamp: 15 }, { index: 3, timestamp: 25 }];

test("converte quadros em instantes, sem repetição e em ordem", () => {
  const out = withTimestamps([{ text: "a", confidence: "alta", evidence_frames: [3, 1, 3] }], frames);
  assert.deepEqual(out[0].evidence_timestamps, [5, 25]);
  assert.equal("evidence_frames" in out[0], false);
});

test("descarta achados sem evidência válida (quadro inexistente ou lista vazia)", () => {
  const out = withTimestamps([
    { text: "inventado", evidence_frames: [99] },
    { text: "sem evidência", evidence_frames: [] },
    { text: "ok", evidence_frames: [2] },
  ], frames);
  assert.equal(out.length, 1);
  assert.equal(out[0].text, "ok");
});
