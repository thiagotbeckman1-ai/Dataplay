// Intensidade ao longo do jogo, queda de rendimento e recuperação para a posição base.
// Tudo calculado por CÓDIGO a partir das posições rastreadas (metros na quadra). Quando não há
// dados suficientes, o campo fica null e o app mostra "indisponível" com o motivo — nunca inventa valores.

export type Pt = { t: number; x: number; y: number };

export type Intensity = {
  /** Velocidade média (m/s) por janela de tempo; null = jogador pouco rastreado naquela janela. */
  timeline: { bucketS: number; speeds: (number | null)[] };
  /** Comparação do primeiro com o último quarto do vídeo (velocidade média em movimento). */
  drop: { firstMs: number; lastMs: number; pct: number } | null;
  /** Depois de uma arrancada, quanto tempo leva para voltar a até 1,5 m da posição base. */
  recovery: { medianS: number; events: number } | null;
  /** % do tempo rastreado acima de 2 m/s (deslocamento forte). */
  highSharePct: number;
};

export const HIGH_SPEED = 2.0;      // m/s
export const BASE_RADIUS_M = 1.5;
const RECOVERY_MAX_S = 8;
const MIN_QUARTER_S = 8;           // segundos rastreados mínimos em cada quarto para comparar
const MIN_SPAN_S = 60;             // vídeo precisa ter ao menos 1 min para falar em queda
const MAX_BUCKETS = 30;

type Seg = { t: number; dt: number; d: number; v: number };
const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const r1 = (v: number) => Math.round(v * 10) / 10, r2 = (v: number) => Math.round(v * 100) / 100;

/**
 * @param pts  posições já suavizadas e ordenadas por tempo
 * @param segs trechos válidos entre pontos consecutivos (sem lacunas nem saltos impossíveis)
 * @param sprintEnds índices em `pts` do último ponto de cada arrancada
 * @param maxGap maior intervalo entre pontos considerado contínuo
 */
export function computeIntensity(pts: Pt[], segs: Seg[], sprintEnds: number[], maxGap: number): Intensity {
  const t0 = pts.length ? pts[0].t : 0;
  const span = pts.length ? pts[pts.length - 1].t - t0 : 0;

  // Curva: janelas de pelo menos 5 s, no máximo 30 janelas.
  const bucketS = Math.max(5, Math.ceil(span / MAX_BUCKETS));
  const nb = Math.max(1, Math.ceil(span / bucketS));
  const dist = new Array<number>(nb).fill(0), time = new Array<number>(nb).fill(0);
  for (const s of segs) { const b = Math.min(nb - 1, Math.floor((s.t - t0) / bucketS)); dist[b] += s.d; time[b] += s.dt; }
  const speeds = dist.map((d, i) => (time[i] >= bucketS * 0.3 ? r2(d / time[i]) : null));

  // Queda: velocidade média no 1º quarto x no último quarto do tempo do vídeo.
  let drop: Intensity["drop"] = null;
  if (span >= MIN_SPAN_S) {
    const q = (from: number, to: number) => {
      let d = 0, dt = 0;
      for (const s of segs) if (s.t - t0 >= from && s.t - t0 < to) { d += s.d; dt += s.dt; }
      return dt >= MIN_QUARTER_S ? d / dt : null;
    };
    const first = q(0, span / 4), last = q((3 * span) / 4, span + 1);
    if (first !== null && last !== null && first >= 0.2) drop = { firstMs: r2(first), lastMs: r2(last), pct: Math.round(((first - last) / first) * 100) };
  }

  // Recuperação: posição base = mediana das posições; mede a volta após cada arrancada (só trechos contínuos).
  let recovery: Intensity["recovery"] = null;
  if (pts.length >= 10 && sprintEnds.length) {
    const bx = median(pts.map((p) => p.x)), by = median(pts.map((p) => p.y));
    const near = (p: Pt) => Math.hypot(p.x - bx, p.y - by) <= BASE_RADIUS_M;
    const times: number[] = [];
    for (const e of sprintEnds) {
      if (e < 0 || e >= pts.length || near(pts[e])) continue; // já terminou na base
      for (let j = e + 1; j < pts.length; j++) {
        if (pts[j].t - pts[j - 1].t > maxGap || pts[j].t - pts[e].t > RECOVERY_MAX_S) break;
        if (near(pts[j])) { times.push(pts[j].t - pts[e].t); break; }
      }
    }
    if (times.length >= 2) recovery = { medianS: r1(median(times)), events: times.length };
  }

  const total = segs.reduce((a, s) => a + s.dt, 0);
  const high = segs.reduce((a, s) => a + (s.v >= HIGH_SPEED ? s.dt : 0), 0);
  return { timeline: { bucketS, speeds }, drop, recovery, highSharePct: total > 0 ? Math.round((high / total) * 100) : 0 };
}
