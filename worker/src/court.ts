// Geometria da quadra. Módulo PURO e sem imports: a mesma cópia roda no app, na função do Supabase e no worker
// (veja scripts/sync-shared.sh; um teste garante que as cópias não divergem).
export const COURT_W = 8;   // largura (m) — quadra oficial de beach tennis 16 x 8 m
export const COURT_L = 16;  // comprimento (m); a rede fica em y = 8

export type Pt = { x: number; y: number };
/** player: toque no jogador. corners (opcional, só para mapa de calor/distância): esquerdo PERTO, direito PERTO, direito LONGE, esquerdo LONGE. */
export type Tracking = { v: 1; frameTime: number; corners: [Pt, Pt, Pt, Pt] | null; player: Pt };
export type Mat3 = number[]; // 9 números, linha a linha

const inUnit = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1;
const isPt = (p: unknown): p is Pt => !!p && typeof p === "object" && inUnit((p as Pt).x) && inUnit((p as Pt).y);

export function polygonArea(p: Pt[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a.x * b.y - b.x * a.y; }
  return Math.abs(s) / 2;
}

export function isConvex(p: Pt[]): boolean {
  let sign = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], c = p[(i + 2) % p.length];
    const cr = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cr) < 1e-9) return false;
    const s = cr > 0 ? 1 : -1;
    if (sign && s !== sign) return false;
    sign = s;
  }
  return true;
}

/** Valida e normaliza a calibração vinda do cliente; devolve só os campos conhecidos (ou null). */
export function parseTracking(raw: unknown): Tracking | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (r.v !== 1) return null;
  if (typeof r.frameTime !== "number" || !Number.isFinite(r.frameTime) || r.frameTime < 0 || r.frameTime > 86_400) return null;
  if (!isPt(r.player)) return null;
  const player = { x: (r.player as Pt).x, y: (r.player as Pt).y };
  if (r.corners == null) return { v: 1, frameTime: r.frameTime, corners: null, player };
  if (!Array.isArray(r.corners) || r.corners.length !== 4 || !r.corners.every(isPt)) return null;
  const corners = (r.corners as Pt[]).map((p) => ({ x: p.x, y: p.y })) as [Pt, Pt, Pt, Pt];
  if (polygonArea(corners) < 0.03 || !isConvex(corners)) return null;
  return { v: 1, frameTime: r.frameTime, corners, player };
}

/** Homografia 3x3 (h33 = 1) que leva src[i] -> dst[i] (4 pares). Null se degenerada. */
export function homography(src: Pt[], dst: Pt[]): Mat3 | null {
  if (src.length !== 4 || dst.length !== 4) return null;
  const A: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = src[i], { x: u, y: v } = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let c = 0; c < 8; c++) { // eliminação de Gauss com pivô parcial
    let piv = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
    if (Math.abs(A[piv][c]) < 1e-12) return null;
    [A[c], A[piv]] = [A[piv], A[c]];
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k];
    }
  }
  return [A[0][8] / A[0][0], A[1][8] / A[1][1], A[2][8] / A[2][2], A[3][8] / A[3][3], A[4][8] / A[4][4], A[5][8] / A[5][5], A[6][8] / A[6][6], A[7][8] / A[7][7], 1];
}

export function applyH(H: Mat3, x: number, y: number): Pt | null {
  const w = H[6] * x + H[7] * y + H[8];
  if (Math.abs(w) < 1e-9) return null;
  const px = (H[0] * x + H[1] * y + H[2]) / w, py = (H[3] * x + H[4] * y + H[5]) / w;
  return Number.isFinite(px) && Number.isFinite(py) ? { x: px, y: py } : null;
}

/** Imagem (coordenadas 0..1) -> quadra em metros: (0,0) = canto esquerdo perto; x até 8; y até 16. */
export function courtHomography(corners: Pt[]): Mat3 | null {
  return homography(corners, [{ x: 0, y: 0 }, { x: COURT_W, y: 0 }, { x: COURT_W, y: COURT_L }, { x: 0, y: COURT_L }]);
}
