import { test } from "node:test";
import assert from "node:assert/strict";
import { athleteSummary } from "../src/athlete.ts";

test("saúde fora do resumo sem consentimento", () => {
  const s = athleteSummary({ play_style: "ofensivo", injuries: ["punho"], injury_status: "em_tratamento" });
  assert.match(s!, /ofensivo/);
  assert.doesNotMatch(s!, /punho|tratamento/);
});
test("lesões entram com consentimento", () => {
  const s = athleteSummary({ injuries: ["punho", "tornozelo"], injury_status: "dor_recorrente", health_consent_at: "2026-11-25" });
  assert.match(s!, /punho, tornozelo/);
  assert.match(s!, /dor recorrente/);
});
test("sem dados devolve null", () => assert.equal(athleteSummary({}), null));
