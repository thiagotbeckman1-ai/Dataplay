// Checklist "bom / atenção" do relatório, montado só a partir das métricas MEDIDAS pelo worker.
// Sem métrica, sem item: nunca inventa avaliação.

type M = { status?: string; data?: unknown } | undefined;
export type Check = { ok: boolean; title: string; detail: string };

const num = (m: M, k: string): number | null => {
  if (m?.status !== "calculated" || !m.data || typeof m.data !== "object") return null;
  const v = (m.data as Record<string, unknown>)[k];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
};
const br = (v: number, d = 1) => v.toFixed(d).replace(".", ",");

export function reportChecks(metrics: Record<string, M>): Check[] {
  const out: Check[] = [];

  const drop = num(metrics.performance_drop, "pct");
  if (drop !== null) {
    if (drop <= 10) out.push({ ok: true, title: drop < 0 ? "Acelerou no fim do jogo" : "Manteve o ritmo até o fim", detail: `Velocidade média ${drop < 0 ? `${Math.abs(drop)}% maior` : `só ${drop}% menor`} no último quarto do vídeo em relação ao início.` });
    else out.push({ ok: false, title: `Ritmo caiu ${drop}% no fim`, detail: "Sua velocidade média no último quarto do vídeo foi bem menor que no início. Pode ser cansaço: vale incluir treino de resistência e cuidar da hidratação." });
  }

  const rec = num(metrics.recovery_time, "median_s");
  if (rec !== null) {
    if (rec <= 2.5) out.push({ ok: true, title: "Volta rápido para a posição base", detail: `Depois de uma arrancada, você leva em média ${br(rec)} s para voltar à sua posição base.` });
    else out.push({ ok: false, title: "Demora para voltar à posição base", detail: `Depois de uma arrancada, você leva em média ${br(rec)} s para voltar. Voltar mais rápido evita ficar exposto na próxima bola.` });
  }

  const meio = num(metrics.zone_time, "meio");
  if (meio !== null) {
    if (meio > 35) out.push({ ok: false, title: `${meio}% do tempo no meio da quadra`, detail: "É a zona onde é mais difícil defender bolas nos pés. Procure decidir: subir para a rede ou ficar no fundo." });
    else out.push({ ok: true, title: "Pouco tempo parado no meio da quadra", detail: `Só ${meio}% do tempo na zona do meio, onde é mais difícil defender bolas nos pés.` });
  }
  return out;
}

/** Janela de pico (maior velocidade média) e a mais lenta da curva, para destacar no gráfico. */
export function peakIndex(speeds: (number | null)[]): number {
  let best = -1;
  speeds.forEach((v, i) => { if (v !== null && (best < 0 || v > (speeds[best] as number))) best = i; });
  return best;
}
