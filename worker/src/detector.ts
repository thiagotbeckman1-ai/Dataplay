import type { Det } from "./tracker.ts";

/** Detector de pessoas. A implementação real usa um modelo ONNX local (sem custo por chamada). */
export interface PersonDetector {
  /** Lado do quadrado de entrada (letterbox), em pixels. */
  readonly size: number;
  detect(rgb: Uint8Array): Promise<RawBox[]>;
  /** Libera a memória do modelo. */
  release?(): Promise<void>;
}
/** Caixa em pixels do quadrado letterbox. */
export type RawBox = { x1: number; y1: number; x2: number; y2: number; score: number };

export type Letterbox = { scale: number; padX: number; padY: number; w: number; h: number };
export function letterbox(w: number, h: number, size: number): Letterbox {
  const scale = Math.min(size / w, size / h);
  return { scale, padX: (size - w * scale) / 2, padY: (size - h * scale) / 2, w, h };
}

/** Do quadrado letterbox para coordenadas 0..1 do vídeo original; cor média do tronco (peito) para reidentificação. */
export function toDet(b: RawBox, lb: Letterbox, size: number, rgb?: Uint8Array): Det | null {
  const n = (v: number, pad: number, len: number) => Math.min(1, Math.max(0, (v - pad) / len));
  const det: Det = {
    x1: n(b.x1, lb.padX, lb.w * lb.scale), x2: n(b.x2, lb.padX, lb.w * lb.scale),
    y1: n(b.y1, lb.padY, lb.h * lb.scale), y2: n(b.y2, lb.padY, lb.h * lb.scale), score: b.score,
  };
  if (det.x2 - det.x1 < 0.005 || det.y2 - det.y1 < 0.01) return null;
  if (rgb) { // tronco: 20%–55% da altura, 25%–75% da largura da caixa
    const bw = b.x2 - b.x1, bh = b.y2 - b.y1;
    const xa = Math.max(0, Math.floor(b.x1 + bw * 0.25)), xb = Math.min(size - 1, Math.ceil(b.x1 + bw * 0.75));
    const ya = Math.max(0, Math.floor(b.y1 + bh * 0.2)), yb = Math.min(size - 1, Math.ceil(b.y1 + bh * 0.55));
    let r = 0, g = 0, bl = 0, c = 0;
    for (let y = ya; y <= yb; y += 2) for (let x = xa; x <= xb; x += 2) { const i = (y * size + x) * 3; r += rgb[i]; g += rgb[i + 1]; bl += rgb[i + 2]; c++; }
    if (c) det.color = [r / c, g / c, bl / c];
  }
  return det;
}

export function iou(a: RawBox, b: RawBox): number {
  const iw = Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1), ih = Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1);
  if (iw <= 0 || ih <= 0) return 0;
  const inter = iw * ih;
  return inter / ((a.x2 - a.x1) * (a.y2 - a.y1) + (b.x2 - b.x1) * (b.y2 - b.y1) - inter);
}
export function nms(boxes: RawBox[], thr = 0.5): RawBox[] {
  const s = [...boxes].sort((a, b) => b.score - a.score), keep: RawBox[] = [];
  for (const b of s) if (keep.every((k) => iou(k, b) < thr)) keep.push(b);
  return keep;
}

/**
 * Interpreta a saída de modelos no formato "YOLOv8": tensor [1, 4+classes, N] ou [1, N, 4+classes],
 * caixas como (cx, cy, w, h) em pixels do quadrado de entrada, classe 0 = pessoa (COCO).
 */
export function parseYoloOutput(data: ArrayLike<number>, dims: readonly number[], minScore: number): RawBox[] {
  if (dims.length !== 3) return [];
  const [, d1, d2] = dims;
  const attrFirst = d1 < d2; // [1, 84, 8400] (atributos primeiro) vs [1, 8400, 84]
  const n = attrFirst ? d2 : d1, na = attrFirst ? d1 : d2;
  if (na < 5) return [];
  const at = (i: number, a: number) => (attrFirst ? data[a * n + i] : data[i * na + a]);
  const out: RawBox[] = [];
  for (let i = 0; i < n; i++) {
    const score = at(i, 4);
    if (score < minScore) continue;
    const cx = at(i, 0), cy = at(i, 1), w = at(i, 2), h = at(i, 3);
    out.push({ x1: cx - w / 2, y1: cy - h / 2, x2: cx + w / 2, y2: cy + h / 2, score });
  }
  return nms(out);
}

/**
 * Interpreta a saída do YOLOX (Apache-2.0): [1, N, 85] = (cx, cy, w, h, objectness, 80 classes), ainda SEM decodificar.
 * Para cada ponto da grade (passos 8, 16 e 32): cx = (x + gx) * passo, w = exp(w) * passo. Pessoa = classe 0; nota = objectness * classe.
 */
export function parseYoloxOutput(data: ArrayLike<number>, dims: readonly number[], size: number, minScore: number): RawBox[] {
  if (dims.length !== 3 || dims[2] < 6) return [];
  const [, n, na] = dims;
  const cells: [number, number, number][] = []; // [gx, gy, passo]
  for (const stride of [8, 16, 32]) { const g = Math.floor(size / stride); for (let y = 0; y < g; y++) for (let x = 0; x < g; x++) cells.push([x, y, stride]); }
  if (cells.length !== n) return [];
  const out: RawBox[] = [];
  for (let i = 0; i < n; i++) {
    const o = i * na, score = data[o + 4] * data[o + 5];
    if (score < minScore) continue;
    const [gx, gy, st] = cells[i];
    const cx = (data[o] + gx) * st, cy = (data[o + 1] + gy) * st, w = Math.exp(data[o + 2]) * st, h = Math.exp(data[o + 3]) * st;
    out.push({ x1: cx - w / 2, y1: cy - h / 2, x2: cx + w / 2, y2: cy + h / 2, score });
  }
  return nms(out);
}

/** Carrega o modelo ONNX. Devolve null se não houver modelo/biblioteca (o rastreamento fica "indisponível"). */
export async function loadDetector(modelPath: string | undefined, minScore: number, size = 640, format?: string): Promise<PersonDetector | null> {
  if (!modelPath) return null;
  let ort: any;
  try { const name = "onnxruntime-node"; ort = await import(name); } catch { return null; }
  const session = await ort.InferenceSession.create(modelPath);
  const input = session.inputNames[0], output = session.outputNames[0];
  const yolox = (format ?? "yolox") === "yolox"; // YOLOX: entrada BGR 0..255; YOLOv8: RGB 0..1
  return {
    size,
    async detect(rgb) {
      const plane = size * size, t = new Float32Array(3 * plane);
      if (yolox) for (let i = 0; i < plane; i++) { t[i] = rgb[i * 3 + 2]; t[plane + i] = rgb[i * 3 + 1]; t[2 * plane + i] = rgb[i * 3]; }
      else for (let i = 0; i < plane; i++) { t[i] = rgb[i * 3] / 255; t[plane + i] = rgb[i * 3 + 1] / 255; t[2 * plane + i] = rgb[i * 3 + 2] / 255; }
      const res = await session.run({ [input]: new ort.Tensor("float32", t, [1, 3, size, size]) });
      const o = res[output];
      return yolox ? parseYoloxOutput(o.data as Float32Array, o.dims, size, minScore) : parseYoloOutput(o.data as Float32Array, o.dims, minScore);
    },
    async release() { try { await session.release?.(); } catch { /* ignora */ } },
  };
}
