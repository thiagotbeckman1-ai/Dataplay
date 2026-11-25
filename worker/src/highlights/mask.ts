// Máscaras de desfoque (privacidade). PURO: sem ffmpeg nem modelo. Branco (255) = área a desfocar.
import { applyH, type Mat3, type Pt } from "../court.ts";
import type { Det, Sample, UserPoint } from "../tracker.ts";

export type Box = { x1: number; y1: number; x2: number; y2: number }; // 0..1 do quadro

/** Aumenta o polígono a partir do centro: a faixa de escape ao redor da quadra não deve ser desfocada. */
export function expandPolygon(poly: Pt[], k = 1.1): Pt[] {
  const cx = poly.reduce((s, p) => s + p.x, 0) / poly.length, cy = poly.reduce((s, p) => s + p.y, 0) / poly.length;
  return poly.map((p) => ({ x: cx + (p.x - cx) * k, y: cy + (p.y - cy) * k }));
}
const inPoly = (p: Pt, poly: Pt[]) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
};
/** 255 fora da quadra (público, vizinhança), 0 dentro. Sem polígono: tudo 0. */
export function outsideBitmap(poly: Pt[] | null, mw: number, mh: number): Uint8Array {
  const b = new Uint8Array(mw * mh);
  if (!poly) return b;
  for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) b[y * mw + x] = inPoly({ x: (x + 0.5) / mw, y: (y + 0.5) / mh }, poly) ? 0 : 255;
  return b;
}
/** Região do rosto e ombros: 40% superiores da caixa da pessoa, um pouco mais larga. */
export function headBox(d: Det): Box {
  const w = d.x2 - d.x1, h = d.y2 - d.y1;
  return { x1: Math.max(0, d.x1 - w * 0.2), x2: Math.min(1, d.x2 + w * 0.2), y1: Math.max(0, d.y1 - h * 0.05), y2: Math.min(1, d.y1 + h * 0.4) };
}
export function maskFrame(base: Uint8Array, boxes: Box[], mw: number, mh: number): Uint8Array {
  const f = base.slice();
  for (const b of boxes) {
    const x1 = Math.max(0, Math.floor(b.x1 * mw)), x2 = Math.min(mw, Math.ceil(b.x2 * mw));
    const y1 = Math.max(0, Math.floor(b.y1 * mh)), y2 = Math.min(mh, Math.ceil(b.y2 * mh));
    for (let y = y1; y < y2; y++) f.fill(255, y * mw + x1, y * mw + x2);
  }
  return f;
}

const OTHER_DIST = 1.2; // m: quem está a mais que isso do jogador marcado é "outro"
/**
 * Para cada quadro amostrado, caixas de rosto das pessoas que NÃO são o jogador marcado.
 * Sem posição do jogador naquele instante, desfoca todos (privacidade dos outros vem antes da estética).
 */
export function othersBoxes(samples: Sample[], user: UserPoint[], H: Mat3): { t: number; boxes: Box[] }[] {
  const nearest = (t: number): UserPoint | null => {
    let best: UserPoint | null = null;
    for (const u of user) if (Math.abs(u.t - t) <= 0.45 && (!best || Math.abs(u.t - t) < Math.abs(best.t - t))) best = u;
    return best;
  };
  return samples.map((s) => {
    const u = nearest(s.t);
    const boxes = s.dets.filter((d) => {
      if (!u) return true;
      const p = applyH(H, (d.x1 + d.x2) / 2, d.y2);
      return !p || Math.hypot(p.x - u.x, p.y - u.y) > OTHER_DIST;
    }).map(headBox);
    return { t: s.t, boxes };
  });
}
/** Caixas do quadro mais próximo de t, unidas às dos vizinhos (cobre o movimento entre amostras). */
export function boxesAt(frames: { t: number; boxes: Box[] }[], t: number): Box[] {
  if (!frames.length) return [];
  let k = 0;
  frames.forEach((f, i) => { if (Math.abs(f.t - t) < Math.abs(frames[k].t - t)) k = i; });
  return [...(frames[k - 1]?.boxes ?? []), ...frames[k].boxes, ...(frames[k + 1]?.boxes ?? [])];
}
