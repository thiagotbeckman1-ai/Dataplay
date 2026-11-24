/** Modelo de custo da IA por análise e preço mínimo a cobrar. Funções puras; preços vêm de configuração. */

export type ModelPrice = { id: string; label: string; inputPerMTok: number; outputPerMTok: number };

/** Preços oficiais em USD por milhão de tokens, conferidos em platform.claude.com/docs/en/about-claude/pricing em 2026-11-24.
 *  Reconfira antes de decidir preço: eles mudam. Haiku 5.5 sobe de preço acima de 100 mil tokens de prompt (não ocorre aqui). */
export const MODEL_PRICES: ModelPrice[] = [
  { id: "haiku-5.5", label: "Claude Haiku 5.5", inputPerMTok: 0.1, outputPerMTok: 0.5 },
  { id: "sonnet-5.5", label: "Claude Sonnet 5.5", inputPerMTok: 2, outputPerMTok: 10 },
  { id: "opus-5.5", label: "Claude Opus 5.5", inputPerMTok: 4, outputPerMTok: 20 },
  { id: "fable-5.2", label: "Claude Fable 5.2", inputPerMTok: 8, outputPerMTok: 40 },
];
export const BATCH_DISCOUNT = 0.5; // Batch API: 50% em entrada e saída (resposta não imediata)

/** Tokens de uma imagem ≈ largura × altura / 750 (regra de bolso da documentação de visão). Estimativa. */
export const imageTokens = (w: number, h: number) => Math.ceil((w * h) / 750);

export type FrameGeometry = "landscape" | "portrait";
/** O worker redimensiona a largura para frameWidth; a altura segue a proporção do vídeo. */
export function frameTokens(frameWidth: number, geometry: FrameGeometry) {
  const h = geometry === "landscape" ? Math.round((frameWidth * 9) / 16) : Math.round((frameWidth * 16) / 9);
  return imageTokens(frameWidth, h);
}

export type AnalysisUsage = { inputTokens: number; outputTokens: number };
export const estimateAnalysisTokens = (o: { frames: number; frameWidth: number; geometry: FrameGeometry; promptOverheadTokens: number; outputTokens: number }): AnalysisUsage => ({
  inputTokens: o.frames * (frameTokens(o.frameWidth, o.geometry) + 15) + o.promptOverheadTokens, // +15 ≈ rótulo "Quadro n (t s):"
  outputTokens: o.outputTokens,
});

export const tokenCostUsd = (u: AnalysisUsage, p: Pick<ModelPrice, "inputPerMTok" | "outputPerMTok">, batch = false) =>
  ((u.inputTokens * p.inputPerMTok + u.outputTokens * p.outputPerMTok) / 1_000_000) * (batch ? 1 - BATCH_DISCOUNT : 1);

export type Economics = {
  usdToBrl: number;
  analysisAiUsd: number;       // custo de IA por análise
  coachMessageAiUsd: number;   // custo de IA por mensagem do treinador
  storageUsdPerAnalysis: number; // Storage: vídeo (30 dias) + quadros; preencha com o preço vigente
  analysesPerMonth: number;    // uso médio por assinante
  coachMessagesPerMonth: number;
  failureRate: number;         // 0–1: falhas gastam IA mas devolvem o crédito
  retryRate: number;           // 0–1: reprocessamentos extras por análise
  priceBrl: number;            // preço cobrado por mês
  paymentPct: number;          // % do gateway (ex.: 0.0399); preencha com a taxa contratada
  paymentFixedBrl: number;
  taxPct: number;              // impostos sobre receita
  fixedMonthlyBrl: number;     // infraestrutura fixa rateada pelos assinantes (Supabase, worker...)
  targetMargin: number;        // margem bruta alvo, 0–1
};

export function unitEconomics(e: Economics) {
  const wasted = 1 + e.failureRate + e.retryRate; // execuções de IA por análise entregue
  const aiBrl = (e.analysesPerMonth * e.analysisAiUsd * wasted + e.coachMessagesPerMonth * e.coachMessageAiUsd) * e.usdToBrl;
  const storageBrl = e.analysesPerMonth * e.storageUsdPerAnalysis * e.usdToBrl;
  const costBrl = aiBrl + storageBrl + e.fixedMonthlyBrl;
  const feesBrl = e.priceBrl * (e.paymentPct + e.taxPct) + e.paymentFixedBrl;
  const gross = e.priceBrl - feesBrl - costBrl;
  const margin = e.priceBrl > 0 ? gross / e.priceBrl : 0;
  const denom = 1 - e.paymentPct - e.taxPct - e.targetMargin;
  const minPrice = denom > 0 ? (costBrl + e.paymentFixedBrl) / denom : null; // preço mínimo para a margem alvo
  const perAnalysis = e.analysesPerMonth > 0 ? costBrl / e.analysesPerMonth : null;
  return { aiBrl, storageBrl, costBrl, feesBrl, gross, margin, minPrice, perAnalysis };
}

/** Preço sugerido por crédito: (custo por análise ÷ créditos por análise) com a mesma fórmula de margem. */
export function pricePerCredit(costPerAnalysisBrl: number, creditsPerAnalysis: number, p: { paymentPct: number; taxPct: number; targetMargin: number }) {
  const denom = 1 - p.paymentPct - p.taxPct - p.targetMargin;
  return denom > 0 && creditsPerAnalysis > 0 ? costPerAnalysisBrl / creditsPerAnalysis / denom : null;
}
