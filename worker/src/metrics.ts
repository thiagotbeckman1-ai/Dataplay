import type { Movement } from "./movement.ts";
import { HEAT_CELL_M, HEAT_COLS, HEAT_ROWS } from "./movement.ts";

export type Metric =
  | { label: string; status: "calculated"; value: number | string; confidence: number; data?: unknown }
  | { label: string; status: "unavailable"; reason: string };

/**
 * Métricas geradas pelo CÓDIGO, nunca pelo modelo de IA. Só entram como "calculated" valores
 * realmente medidos. O resto é declarado indisponível, sem valores inventados.
 */
export function buildMetrics(input: { durationSeconds: number; framesAnalyzed: number; movement?: Movement | null; movementReason?: string }): Record<string, Metric> {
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
  } else {
    const why = input.movementReason ?? "Marque a quadra e o jogador ao enviar o vídeo para gerar o mapa de calor.";
    out.court_heatmap = na("Mapa de calor da quadra", why);
    out.distance_m = na("Distância percorrida", why);
  }
  out.stroke_counts = na("Contagem de golpes", "A análise usa quadros amostrados, que não permitem contar golpes com confiança.");
  return out;
}
