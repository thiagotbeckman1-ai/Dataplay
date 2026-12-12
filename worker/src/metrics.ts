import type { Movement } from "./movement.ts";
import type { PoseResult } from "./poseRun.ts";
import { HEAT_CELL_M, HEAT_COLS, HEAT_ROWS } from "./movement.ts";

export type Metric =
  | { label: string; status: "calculated"; value: number | string; confidence: number; data?: unknown }
  | { label: string; status: "unavailable"; reason: string };

/**
 * Métricas geradas pelo CÓDIGO, nunca pelo modelo de IA. Só entram como "calculated" valores
 * realmente medidos. O resto é declarado indisponível, sem valores inventados.
 */
export function buildMetrics(input: { durationSeconds: number; framesAnalyzed: number; movement?: Movement | null; movementReason?: string; pose?: PoseResult | null }): Record<string, Metric> {
  const na = (label: string, reason: string): Metric => ({ label, status: "unavailable", reason });
  const out: Record<string, Metric> = {
    video_duration_seconds: { label: "Duração do vídeo (s)", status: "calculated", value: Math.round(input.durationSeconds), confidence: 1 },
    frames_analyzed: { label: "Quadros analisados", status: "calculated", value: input.framesAnalyzed, confidence: 1 },
    serve_speed_kmh: na("Velocidade do saque", "Exige rastreamento de bola validado; ainda não implementado."),
    ball_tracking: na("Rastreamento da bola", "Ainda não implementado."),
  };
  const m = input.movement;
  if (m) {
    const conf = Math.round(Math.min(0.85, m.trackedFraction * 0.85) * 100) / 100;
    out.distance_m = { label: "Distância percorrida (trechos rastreados, m)", status: "calculated", value: m.distanceM, confidence: conf };
    out.sprints = { label: "Arrancadas (≥ 3 m/s)", status: "calculated", value: m.sprints, confidence: conf };
    out.zone_time = { label: "Tempo por zona", status: "calculated", value: `rede ${m.zones.rede}% · meio ${m.zones.meio}% · fundo ${m.zones.fundo}%`, confidence: conf, data: m.zones };
    out.court_heatmap = {
      label: "Mapa de calor da quadra", status: "calculated", confidence: conf,
      value: `${m.trackedSeconds}s rastreados (${Math.round(m.trackedFraction * 100)}% do vídeo)`,
      data: { cols: HEAT_COLS, rows: HEAT_ROWS, cell_m: HEAT_CELL_M, seconds: m.heat, tracked_fraction: m.trackedFraction },
    };
    const it = m.intensity;
    if (it) {
      out.intensity_timeline = { label: "Curva de intensidade", status: "calculated", confidence: conf, value: `velocidade média a cada ${it.timeline.bucketS} s`, data: { bucket_s: it.timeline.bucketS, speeds: it.timeline.speeds } };
      out.high_intensity_share = { label: "Tempo em deslocamento forte (≥ 2 m/s)", status: "calculated", value: `${it.highSharePct}%`, confidence: conf, data: { pct: it.highSharePct } };
      out.performance_drop = it.drop
        ? { label: "Variação de velocidade (início x fim)", status: "calculated", confidence: conf, value: `${it.drop.pct >= 0 ? "queda" : "aumento"} de ${Math.abs(it.drop.pct)}%`, data: { first_ms: it.drop.firstMs, last_ms: it.drop.lastMs, pct: it.drop.pct } }
        : na("Variação de velocidade (início x fim)", "Precisa de pelo menos 1 minuto de vídeo com o jogador rastreado no começo e no fim.");
      out.recovery_time = it.recovery
        ? { label: "Volta à posição base após arrancadas", status: "calculated", confidence: conf, value: `${String(it.recovery.medianS).replace(".", ",")} s (mediana de ${it.recovery.events})`, data: { median_s: it.recovery.medianS, events: it.recovery.events } }
        : na("Volta à posição base após arrancadas", "Poucas arrancadas seguidas de volta à posição base neste vídeo.");
    }
  } else {
    const why = input.movementReason ?? "Marque a quadra e o jogador ao enviar o vídeo para gerar o mapa de calor.";
    out.court_heatmap = na("Mapa de calor da quadra", why);
    out.distance_m = na("Distância percorrida", why);
  }
  const p = input.pose;
  if (p?.ok) {
    out.pose_moments = {
      label: "Técnica do corpo (esqueleto)", status: "calculated", confidence: 0.6,
      value: `${p.moments.length} de ${p.tried} lances analisados`,
      data: { moments: p.moments.map((m) => ({ t: m.t, skill: m.skill, label: m.label, frames: m.frames, knee_flex_deg: m.kneeFlexDeg, arm_ext_deg: m.armExtDeg, contact_above_head: m.contactAboveHead, image: m.image })) },
    };
  } else out.pose_moments = na("Técnica do corpo (esqueleto)", p ? p.reason : "Precisa do rastreamento do jogador marcado, que não foi possível neste vídeo. Grave com a câmera parada mostrando a quadra inteira e marque você no envio.");
  out.stroke_counts = na("Contagem de golpes", "A análise usa quadros amostrados, que não permitem contar golpes com confiança.");
  return out;
}
