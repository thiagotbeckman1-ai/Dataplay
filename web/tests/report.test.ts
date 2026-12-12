import test from "node:test";
import assert from "node:assert/strict";
import { peakIndex, reportChecks } from "../src/lib/report.ts";

const calc = (data: Record<string, number>) => ({ status: "calculated", data });

test("reportChecks: avalia queda, volta à base e meio da quadra só com métricas medidas", () => {
  const c = reportChecks({ performance_drop: calc({ pct: 22 }), recovery_time: calc({ median_s: 1.8 }), zone_time: calc({ rede: 40, meio: 20, fundo: 40 }) });
  assert.deepEqual(c.map((x) => x.ok), [false, true, true]);
  assert.match(c[0].title, /22%/);
  assert.match(c[1].detail, /1,8 s/);
});

test("reportChecks: métrica indisponível não gera item", () => {
  assert.deepEqual(reportChecks({ performance_drop: { status: "unavailable" }, zone_time: undefined }), []);
  assert.equal(reportChecks({ performance_drop: calc({ pct: -5 }) })[0].title, "Acelerou no fim do jogo");
});

test("peakIndex ignora janelas sem dados", () => {
  assert.equal(peakIndex([null, 1.2, 2.5, null, 0.4]), 2);
  assert.equal(peakIndex([null, null]), -1);
});
