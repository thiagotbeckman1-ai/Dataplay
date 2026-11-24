export type Metric =
  | { label: string; status: "calculated"; value: number | string; confidence: number }
  | { label: string; status: "unavailable"; reason: string };

/**
 * Métricas geradas pelo CÓDIGO, nunca pelo modelo de IA. Só entram como "calculated" valores
 * realmente medidos (duração e quadros). O resto é declarado indisponível, sem valores inventados.
 */
export function buildMetrics(input: { durationSeconds: number; framesAnalyzed: number }): Record<string, Metric> {
  const na = (label: string, reason: string): Metric => ({ label, status: "unavailable", reason });
  return {
    video_duration_seconds: { label: "Duração do vídeo (s)", status: "calculated", value: Math.round(input.durationSeconds), confidence: 1 },
    frames_analyzed: { label: "Quadros analisados", status: "calculated", value: input.framesAnalyzed, confidence: 1 },
    serve_speed_kmh: na("Velocidade do saque", "Exige rastreamento de bola validado; ainda não implementado."),
    ball_tracking: na("Rastreamento da bola", "Ainda não implementado."),
    court_heatmap: na("Mapa de calor da quadra", "Exige mapeamento da quadra; ainda não implementado."),
    stroke_counts: na("Contagem de golpes", "A análise usa quadros amostrados, que não permitem contar golpes com confiança."),
  };
}
