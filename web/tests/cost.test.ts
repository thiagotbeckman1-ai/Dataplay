import { test } from "node:test";
import assert from "node:assert/strict";
import { estimateAnalysisTokens, frameTokens, imageTokens, pricePerCredit, tokenCostUsd, unitEconomics } from "../src/lib/cost.ts";

test("tokens de imagem seguem largura x altura / 750", () => {
  assert.equal(imageTokens(750, 750), 750);
  assert.equal(frameTokens(768, "landscape"), Math.ceil((768 * 432) / 750));
  assert.ok(frameTokens(768, "portrait") > 3 * frameTokens(768, "landscape") - 1); // vídeo em pé custa ~3,2x mais por quadro
});

test("custo por análise: 12 quadros em pé no Sonnet 5.5", () => {
  const u = estimateAnalysisTokens({ frames: 12, frameWidth: 768, geometry: "portrait", promptOverheadTokens: 1200, outputTokens: 2000 });
  const usd = tokenCostUsd(u, { inputPerMTok: 2, outputPerMTok: 10 });
  assert.equal(u.inputTokens, 12 * (frameTokens(768, "portrait") + 15) + 1200);
  assert.ok(Math.abs(usd - (u.inputTokens * 2 + 2000 * 10) / 1e6) < 1e-12);
  assert.ok(Math.abs(tokenCostUsd(u, { inputPerMTok: 2, outputPerMTok: 10 }, true) - usd / 2) < 1e-12);
});

const base = { usdToBrl: 5, analysisAiUsd: 0.05, coachMessageAiUsd: 0.01, storageUsdPerAnalysis: 0, analysesPerMonth: 10, coachMessagesPerMonth: 20, failureRate: 0, retryRate: 0, priceBrl: 50, paymentPct: 0.04, paymentFixedBrl: 0, taxPct: 0, fixedMonthlyBrl: 0, targetMargin: 0.6 };

test("economia unitária e preço mínimo", () => {
  const r = unitEconomics(base);
  assert.ok(Math.abs(r.costBrl - (10 * 0.05 + 20 * 0.01) * 5) < 1e-9); // 3,50
  assert.ok(Math.abs(r.gross - (50 - 2 - 3.5)) < 1e-9);
  const min = r.minPrice!; // com esse preço a margem fecha exatamente no alvo
  const again = unitEconomics({ ...base, priceBrl: min });
  assert.ok(Math.abs(again.margin - 0.6) < 1e-9);
});

test("falhas e reprocessos aumentam o custo; margem impossível devolve null", () => {
  assert.ok(unitEconomics({ ...base, failureRate: 0.1, retryRate: 0.1 }).costBrl > unitEconomics(base).costBrl);
  assert.equal(unitEconomics({ ...base, targetMargin: 0.97 }).minPrice, null);
  assert.equal(pricePerCredit(1, 0, { paymentPct: 0, taxPct: 0, targetMargin: 0.5 }), null);
});
