import { courtHomography, parseTracking } from "./court.ts";
import { loadDetector, letterbox, toDet, type PersonDetector } from "./detector.ts";
import { computeMovement, movementSummary, type Movement } from "./movement.ts";
import { probeSize, sampleRaw } from "./sampler.ts";
import { trackUser, type Sample } from "./tracker.ts";

/** Caixa do jogador marcado no quadro (0..1) a cada amostra rastreada. */
export type PlayerBox = { t: number; x1: number; y1: number; x2: number; y2: number };
export type MeasureCfg = { modelPath?: string; format?: string; fps: number; maxSeconds: number; minScore: number };
export type MeasureResult =
  | { ok: true; movement: Movement; summary: string; fps: number; analyzedSeconds: number; boxes: PlayerBox[] }
  | { ok: false; reason: string };

let cached: { path: string; det: PersonDetector | null } | null = null;
async function detector(cfg: MeasureCfg) {
  if (!cached || cached.path !== (cfg.modelPath ?? "")) cached = { path: cfg.modelPath ?? "", det: await loadDetector(cfg.modelPath, cfg.minScore, 640, cfg.format) };
  return cached.det;
}

/** Libera o detector da memória (o servidor tem 1 GB; a análise de pose carrega outro modelo em seguida). */
export async function releaseDetector() {
  const d = cached?.det; cached = null;
  await d?.release?.();
}

/** Mede a movimentação do jogador marcado. NUNCA lança: qualquer falha vira "indisponível" e a análise segue. */
export async function measureMovement(file: string, rawTracking: unknown, cfg: MeasureCfg, onProgress?: (frac: number) => void, duration?: number): Promise<MeasureResult> {
  try {
    const tracking = parseTracking(rawTracking);
    if (!tracking) return { ok: false, reason: "Marcação da quadra ausente ou inválida." };
    if (!tracking.corners) return { ok: false, reason: "Para o mapa de calor e a distância, marque também os 4 cantos da quadra ao enviar o vídeo." };
    const H = courtHomography(tracking.corners);
    if (!H) return { ok: false, reason: "Marcação da quadra inválida." };
    const det = await detector(cfg);
    if (!det) return { ok: false, reason: "Detector de pessoas não configurado neste servidor." };

    const { w, h } = await probeSize(file);
    const lb = letterbox(w, h, det.size);
    const limit = Math.min(cfg.maxSeconds, duration ?? cfg.maxSeconds);
    const samples: Sample[] = [];
    for await (const f of sampleRaw(file, cfg.fps, det.size, cfg.maxSeconds)) {
      const boxes = await det.detect(f.rgb);
      const dets = boxes.map((b) => toDet(b, lb, det.size, f.rgb)).filter((d): d is NonNullable<typeof d> => !!d);
      samples.push({ t: f.t, dets });
      if (onProgress && samples.length % 25 === 0) onProgress(Math.min(1, f.t / limit));
    }
    const tr = trackUser(samples, H, tracking);
    if (!tr.ok) return { ok: false, reason: tr.reason };
    const movement = computeMovement(tr.points, tr.samples, cfg.fps);
    if (!movement) return { ok: false, reason: "Poucos quadros com o jogador rastreado." };
    if (movement.trackedFraction < 0.25) return { ok: false, reason: `O jogador foi rastreado em apenas ${Math.round(movement.trackedFraction * 100)}% do vídeo (câmera em movimento, jogador pequeno ou muitas oclusões).` };
    const boxes: PlayerBox[] = tr.points.flatMap((p) => (p.box ? [{ t: p.t, ...p.box }] : []));
    return { ok: true, movement, summary: movementSummary(movement, tr.reference), fps: cfg.fps, analyzedSeconds: Math.round(samples.length / cfg.fps), boxes };
  } catch (e) {
    return { ok: false, reason: `Falha no rastreamento (${e instanceof Error ? e.message.slice(0, 80) : "erro"}).` };
  }
}
