// Pose do jogador (esqueleto de 17 pontos, padrão COCO) nos momentos que a análise apontou.
// Modelo: RTMPose-m (OpenMMLab, código Apache-2.0), versão FIXA baixada no Dockerfile; trocável por POSE_MODEL_PATH.
// Tudo aqui mede ângulos/posições a partir dos pontos detectados. Sem pontos confiáveis, o lance fica de fora — nunca inventa.

export const KP = { nose: 0, lsho: 5, rsho: 6, lelb: 7, relb: 8, lwri: 9, rwri: 10, lhip: 11, rhip: 12, lknee: 13, rknee: 14, lank: 15, rank: 16 } as const;
export const SKELETON: [number, number][] = [[5, 7], [7, 9], [6, 8], [8, 10], [5, 6], [5, 11], [6, 12], [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [0, 5], [0, 6]];
export const IN_W = 192, IN_H = 256, SIMCC_RATIO = 2;
const MEAN = [123.675, 116.28, 103.53], STD = [58.395, 57.12, 57.375];

export type Kp = { x: number; y: number; s: number };
export type Rect = { x: number; y: number; w: number; h: number };
export type Box01 = { t: number; x1: number; y1: number; x2: number; y2: number };
export type Frame = { w: number; h: number; rgb: Uint8Array };

/** Caixa do jogador em t, interpolada entre as amostras do rastreamento (no máximo 0,4 s de distância). */
export function boxAt(boxes: Box01[], t: number): Box01 | null {
  let a: Box01 | null = null, b: Box01 | null = null;
  for (const x of boxes) { if (x.t <= t && (!a || x.t > a.t)) a = x; if (x.t >= t && (!b || x.t < b.t)) b = x; }
  if (a && b && b.t > a.t && b.t - a.t <= 0.8) { const f = (t - a.t) / (b.t - a.t), l = (p: number, q: number) => p + (q - p) * f; return { t, x1: l(a.x1, b.x1), y1: l(a.y1, b.y1), x2: l(a.x2, b.x2), y2: l(a.y2, b.y2) }; }
  const n = [a, b].filter((x): x is Box01 => !!x && Math.abs(x.t - t) <= 0.4).sort((p, q) => Math.abs(p.t - t) - Math.abs(q.t - t))[0];
  return n ?? null;
}

/** Recorte (em pixels do quadro) ao redor da caixa: 25% maior e na proporção 3:4 da entrada do modelo. */
export function cropRect(b: Box01, fw: number, fh: number, pad = 1.25): Rect {
  const cx = ((b.x1 + b.x2) / 2) * fw, cy = ((b.y1 + b.y2) / 2) * fh;
  let w = (b.x2 - b.x1) * fw * pad, h = (b.y2 - b.y1) * fh * pad;
  const ar = IN_W / IN_H;
  if (w / h > ar) h = w / ar; else w = h * ar;
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}

/** Reamostra (bilinear) um retângulo do quadro para ow×oh RGB; fora do quadro fica preto. */
export function resample(f: Frame, r: Rect, ow: number, oh: number): Uint8Array {
  const out = new Uint8Array(ow * oh * 3), sx = r.w / ow, sy = r.h / oh;
  for (let v = 0; v < oh; v++) {
    const y = r.y + (v + 0.5) * sy - 0.5, y0 = Math.floor(y), fy = y - y0;
    for (let u = 0; u < ow; u++) {
      const x = r.x + (u + 0.5) * sx - 0.5, x0 = Math.floor(x), fx = x - x0, o = (v * ow + u) * 3;
      for (let c = 0; c < 3; c++) {
        const px = (xx: number, yy: number) => (xx < 0 || yy < 0 || xx >= f.w || yy >= f.h ? 0 : f.rgb[(yy * f.w + xx) * 3 + c]);
        out[o + c] = Math.round(px(x0, y0) * (1 - fx) * (1 - fy) + px(x0 + 1, y0) * fx * (1 - fy) + px(x0, y0 + 1) * (1 - fx) * fy + px(x0 + 1, y0 + 1) * fx * fy);
      }
    }
  }
  return out;
}

/** RGB 192×256 → tensor CHW normalizado (média/desvio do ImageNet, como no treino do RTMPose). */
export function toTensor(rgb: Uint8Array): Float32Array {
  const plane = IN_W * IN_H, t = new Float32Array(3 * plane);
  for (let i = 0; i < plane; i++) for (let c = 0; c < 3; c++) t[c * plane + i] = (rgb[i * 3 + c] - MEAN[c]) / STD[c];
  return t;
}

/** Decodifica SimCC: para cada ponto, o maior valor em x e em y. Nota = o menor dos dois máximos. Coordenadas na entrada 192×256. */
export function decodeSimcc(sx: ArrayLike<number>, sy: ArrayLike<number>, k: number, wx: number, wy: number): Kp[] {
  const out: Kp[] = [];
  for (let j = 0; j < k; j++) {
    let bx = 0, mx = -Infinity, by = 0, my = -Infinity;
    for (let i = 0; i < wx; i++) { const v = sx[j * wx + i]; if (v > mx) { mx = v; bx = i; } }
    for (let i = 0; i < wy; i++) { const v = sy[j * wy + i]; if (v > my) { my = v; by = i; } }
    out.push({ x: bx / SIMCC_RATIO, y: by / SIMCC_RATIO, s: Math.min(mx, my) });
  }
  return out;
}
/** Da entrada do modelo para pixels do quadro. */
export const toFrame = (kps: Kp[], r: Rect): Kp[] => kps.map((p) => ({ x: r.x + ((p.x + 0.5) * r.w) / IN_W - 0.5, y: r.y + ((p.y + 0.5) * r.h) / IN_H - 0.5, s: p.s }));

/** Ângulo em B (graus) formado por A-B-C. */
export function angle(a: Kp, b: Kp, c: Kp): number {
  const v1x = a.x - b.x, v1y = a.y - b.y, v2x = c.x - b.x, v2y = c.y - b.y;
  const d = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (!d) return NaN;
  return (Math.acos(Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / d))) * 180) / Math.PI;
}

export type FramePose = { t: number; kps: Kp[] };
export type MomentPose = {
  t: number; skill: string; label: string;
  frames: number;                         // quadros com pose confiável
  kneeFlexDeg: number | null;             // maior flexão do joelho na janela (180 − ângulo; 0 = perna esticada)
  armExtDeg: number | null;               // ângulo do cotovelo do braço mais alto no ponto mais alto (180 = estendido)
  contactAboveHead: boolean | null;       // punho acima do nariz no ponto mais alto
  keyIndex: number;                       // quadro escolhido para a foto
};
const OVERHEAD = new Set(["saque", "smash"]);

/** Métricas de um lance a partir das poses da janela. minScore: nota mínima de cada ponto usado. */
export function momentMetrics(poses: FramePose[], skill: string, minScore: number): Omit<MomentPose, "t" | "skill" | "label"> | null {
  const ok = (p: Kp) => p.s >= minScore;
  const good = poses.map((p, i) => ({ ...p, i })).filter((p) => p.kps.filter(ok).length >= 10);
  if (good.length < 4) return null;

  let bestKnee: { flex: number; i: number } | null = null;
  for (const p of good) for (const [h, k, a] of [[KP.lhip, KP.lknee, KP.lank], [KP.rhip, KP.rknee, KP.rank]] as const) {
    if (![h, k, a].every((j) => ok(p.kps[j]))) continue;
    const flex = 180 - angle(p.kps[h], p.kps[k], p.kps[a]);
    if (Number.isFinite(flex) && (!bestKnee || flex > bestKnee.flex)) bestKnee = { flex, i: p.i };
  }

  // Ponto mais alto do punho (em relação ao ombro, normalizado pelo tronco): é onde acontece o contato no saque/smash.
  let top: { rise: number; i: number; ext: number | null; above: boolean } | null = null;
  for (const p of good) {
    const k = p.kps;
    if (!ok(k[KP.lsho]) || !ok(k[KP.rsho]) || !ok(k[KP.lhip]) || !ok(k[KP.rhip])) continue;
    const shY = (k[KP.lsho].y + k[KP.rsho].y) / 2, hipY = (k[KP.lhip].y + k[KP.rhip].y) / 2, torso = Math.abs(hipY - shY);
    if (torso < 4) continue;
    for (const [s, e, w] of [[KP.lsho, KP.lelb, KP.lwri], [KP.rsho, KP.relb, KP.rwri]] as const) {
      if (!ok(k[w])) continue;
      const rise = (shY - k[w].y) / torso;
      if (!top || rise > top.rise) top = { rise, i: p.i, ext: ok(k[s]) && ok(k[e]) ? angle(k[s], k[e], k[w]) : null, above: ok(k[KP.nose]) ? k[w].y < k[KP.nose].y : rise > 0.6 };
    }
  }

  const overhead = OVERHEAD.has(skill);
  return {
    frames: good.length,
    kneeFlexDeg: bestKnee ? Math.round(bestKnee.flex) : null,
    armExtDeg: overhead && top?.ext != null && Number.isFinite(top.ext) ? Math.round(top.ext) : null,
    contactAboveHead: overhead && top ? top.above : null,
    keyIndex: overhead && top ? top.i : bestKnee?.i ?? good[Math.floor(good.length / 2)].i,
  };
}

/** Desenha o esqueleto (linhas grossas + juntas) direto no RGB. */
export function drawSkeleton(img: Frame, kps: Kp[], minScore: number, thick = 3) {
  const put = (x: number, y: number, c: number[]) => { if (x < 0 || y < 0 || x >= img.w || y >= img.h) return; const o = (y * img.w + x) * 3; img.rgb[o] = c[0]; img.rgb[o + 1] = c[1]; img.rgb[o + 2] = c[2]; };
  const dot = (cx: number, cy: number, r: number, c: number[]) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) put(Math.round(cx + x), Math.round(cy + y), c); };
  const LINE = [74, 222, 128], JOINT = [255, 255, 255], EDGE = [20, 20, 20];
  for (const [a, b] of SKELETON) {
    const p = kps[a], q = kps[b];
    if (p.s < minScore || q.s < minScore) continue;
    const n = Math.ceil(Math.hypot(q.x - p.x, q.y - p.y));
    for (let i = 0; i <= n; i++) { const f = n ? i / n : 0; dot(p.x + (q.x - p.x) * f, p.y + (q.y - p.y) * f, thick, LINE); }
  }
  kps.forEach((p, j) => { if (j >= 5 && p.s >= minScore) { dot(p.x, p.y, thick + 2, EDGE); dot(p.x, p.y, thick + 1, JOINT); } });
}

/** Instantes a analisar: os que a IA apontou em achados de golpe, priorizando saque/smash; no máximo `max`, separados por 2,5 s. */
export function pickPoseMoments(lists: { items: unknown; label: string }[], duration: number, max = 4): { t: number; skill: string; label: string }[] {
  const PRI: Record<string, number> = { saque: 0, smash: 1, voleio: 2, devolucao: 3, defesa: 4 };
  const cand: { t: number; skill: string; label: string; pri: number }[] = [];
  for (const l of lists) for (const it of Array.isArray(l.items) ? l.items : []) {
    const o = it as { skill?: string; evidence_timestamps?: number[]; text?: string };
    if (!o?.skill || !(o.skill in PRI)) continue;
    for (const t of o.evidence_timestamps ?? []) if (t >= 0 && t <= duration) cand.push({ t, skill: o.skill, label: l.label, pri: PRI[o.skill] });
  }
  cand.sort((a, b) => a.pri - b.pri || a.t - b.t);
  const out: typeof cand = [];
  for (const c of cand) { if (out.length >= max) break; if (out.every((o) => Math.abs(o.t - c.t) >= 2.5)) out.push(c); }
  return out.sort((a, b) => a.t - b.t).map(({ pri: _, ...r }) => r);
}
