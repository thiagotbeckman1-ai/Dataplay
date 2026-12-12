import { COURT_L, COURT_W, applyH, type Mat3, type Pt, type Tracking } from "./court.ts";

/** Caixa de uma pessoa, em coordenadas 0..1 do quadro (já sem a margem do letterbox). */
export type Det = { x1: number; y1: number; x2: number; y2: number; score: number; color?: [number, number, number] };
export type Sample = { t: number; dets: Det[] };
/** Posição do jogador na quadra (m) e, quando há, a caixa dele no quadro (0..1) — usada pela análise de pose. */
export type UserPoint = { t: number; x: number; y: number; box?: { x1: number; y1: number; x2: number; y2: number } };
const boxOf = (d: Det) => ({ x1: d.x1, y1: d.y1, x2: d.x2, y2: d.y2 });
export type TrackResult = { ok: true; points: UserPoint[]; samples: number; reference: Pt } | { ok: false; reason: string };

const MAX_SPEED = 8;    // m/s: acima disso não é o mesmo jogador
const MARGIN = 3;       // m além das linhas ainda considerados "na quadra"
const MAX_REACH = 7;    // m: teto do raio de busca após perdas longas
const COLOR_WEIGHT = 1.5;

type Track = { pos: Pt; t: number; color?: [number, number, number]; user: boolean };

const foot = (H: Mat3, d: Det) => applyH(H, (d.x1 + d.x2) / 2, d.y2);
const inCourt = (p: Pt) => p.x >= -MARGIN && p.x <= COURT_W + MARGIN && p.y >= -MARGIN && p.y <= COURT_L + MARGIN;
const colorDist = (a?: number[], b?: number[]) => (a && b ? Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 441.67 : 0);

function cost(tr: Track, p: Pt, color: Det["color"], t: number): number {
  const reach = Math.min(MAX_SPEED * Math.abs(t - tr.t) + 0.8, MAX_REACH);
  const d = Math.hypot(p.x - tr.pos.x, p.y - tr.pos.y);
  return d > reach ? Infinity : d / reach + COLOR_WEIGHT * colorDist(tr.color, color);
}

/** Escolhe, no quadro de referência, a pessoa tocada pelo usuário (caixa que contém o toque; senão a mais próxima). */
function pickUser(dets: Det[], tap: Pt): number {
  let best = -1, bestArea = Infinity;
  dets.forEach((d, i) => {
    if (tap.x >= d.x1 && tap.x <= d.x2 && tap.y >= d.y1 && tap.y <= d.y2) {
      const a = (d.x2 - d.x1) * (d.y2 - d.y1);
      if (a < bestArea) { bestArea = a; best = i; }
    }
  });
  if (best >= 0) return best;
  let dist = 0.15; // até 15% do quadro de distância do centro da caixa
  dets.forEach((d, i) => {
    const m = Math.hypot((d.x1 + d.x2) / 2 - tap.x, (d.y1 + d.y2) / 2 - tap.y);
    if (m < dist) { dist = m; best = i; }
  });
  return best;
}

/** Um sentido de percurso (a partir do quadro de referência). Associação gulosa por menor custo entre todas as pessoas. */
function pass(seq: Sample[], H: Mat3, userIdx: number): UserPoint[] {
  const out: UserPoint[] = [];
  let tracks: Track[] = [];
  seq[0].dets.forEach((d, i) => {
    const p = foot(H, d);
    if (!p || (i !== userIdx && !inCourt(p))) return;
    tracks.push({ pos: p, t: seq[0].t, color: d.color, user: i === userIdx });
    if (i === userIdx) out.push({ t: seq[0].t, x: p.x, y: p.y, box: boxOf(d) });
  });
  for (let s = 1; s < seq.length; s++) {
    const smp = seq[s];
    const cand: { p: Pt; color: Det["color"]; d: Det }[] = [];
    for (const d of smp.dets) { const p = foot(H, d); if (p && inCourt(p)) cand.push({ p, color: d.color, d }); }
    const pairs: { ti: number; ci: number; c: number }[] = [];
    tracks.forEach((tr, ti) => cand.forEach((c, ci) => { const k = cost(tr, c.p, c.color, smp.t); if (k < Infinity) pairs.push({ ti, ci, c: k }); }));
    pairs.sort((a, b) => a.c - b.c);
    const usedT = new Set<number>(), usedC = new Set<number>();
    for (const pr of pairs) {
      if (usedT.has(pr.ti) || usedC.has(pr.ci)) continue;
      usedT.add(pr.ti); usedC.add(pr.ci);
      const tr = tracks[pr.ti], c = cand[pr.ci];
      tr.pos = c.p; tr.t = smp.t;
      if (c.color) tr.color = tr.color ? (tr.color.map((v, k) => 0.8 * v + 0.2 * c.color![k]) as [number, number, number]) : c.color;
      if (tr.user) out.push({ t: smp.t, x: c.p.x, y: c.p.y, box: boxOf(c.d) });
    }
    cand.forEach((c, ci) => { if (!usedC.has(ci)) tracks.push({ pos: c.p, t: smp.t, color: c.color, user: false }); });
    tracks = tracks.filter((tr) => tr.user || Math.abs(smp.t - tr.t) <= 5);
  }
  return out;
}

export function trackUser(samples: Sample[], H: Mat3, tr: Tracking): TrackResult {
  if (samples.length < 3) return { ok: false, reason: "Poucos quadros para rastrear." };
  // Quadro de referência: o mais próximo do toque em que o detector achou alguém no ponto marcado.
  // O detector pode falhar justamente naquele quadro (desfoque, oclusão), então tentamos até ~2 s antes e depois.
  const order = samples.map((s, i) => ({ i, d: Math.abs(s.t - tr.frameTime) })).filter((x) => x.d <= 2.05).sort((a, b) => a.d - b.d);
  let k = order[0]?.i ?? 0, idx = -1;
  for (const o of order) { const j = pickUser(samples[o.i].dets, tr.player); if (j >= 0) { k = o.i; idx = j; break; } }
  if (idx < 0) return { ok: false, reason: "Não encontramos o jogador no ponto marcado (talvez esteja cortado ou muito pequeno no vídeo)." };
  const reference = foot(H, samples[k].dets[idx]);
  if (!reference) return { ok: false, reason: "Marcação da quadra inválida." };
  const fwd = pass(samples.slice(k), H, idx);
  const bwd = pass(samples.slice(0, k + 1).reverse(), H, idx).slice(1);
  const points = [...bwd.reverse(), ...fwd].sort((a, b) => a.t - b.t);
  return { ok: true, points, samples: samples.length, reference };
}
