import { courtHomography, parseTracking } from "../court.ts";
import { loadDetector, letterbox, toDet, type PersonDetector } from "../detector.ts";
import type { MeasureCfg } from "../measure.ts";
import { probeSize, sampleRaw } from "../sampler.ts";
import { trackUser, type Sample } from "../tracker.ts";
import { othersBoxes, type Box } from "./mask.ts";

export type OthersResult = { ok: true; frames: { t: number; boxes: Box[] }[] } | { ok: false; reason: string };

let cached: { path: string; det: PersonDetector | null } | null = null;
/** Caixas de rosto dos outros jogadores até `upTo` s. NUNCA lança: falha vira "ok:false" e o vídeo sai só com o desfoque ao redor. */
export async function detectOthers(file: string, rawTracking: unknown, cfg: MeasureCfg, upTo: number): Promise<OthersResult> {
  try {
    const tracking = parseTracking(rawTracking);
    if (!tracking?.corners) return { ok: false, reason: "sem marcação dos cantos da quadra" };
    const H = courtHomography(tracking.corners);
    if (!H) return { ok: false, reason: "marcação da quadra inválida" };
    if (!cached || cached.path !== (cfg.modelPath ?? "")) cached = { path: cfg.modelPath ?? "", det: await loadDetector(cfg.modelPath, cfg.minScore, 640, cfg.format) };
    const det = cached.det;
    if (!det) return { ok: false, reason: "detector de pessoas não configurado" };
    const { w, h } = await probeSize(file);
    const lb = letterbox(w, h, det.size);
    const limit = Math.min(cfg.maxSeconds, Math.max(upTo, tracking.frameTime + 1));
    const samples: Sample[] = [];
    for await (const f of sampleRaw(file, cfg.fps, det.size, limit)) {
      const boxes = await det.detect(f.rgb);
      samples.push({ t: f.t, dets: boxes.map((b) => toDet(b, lb, det.size, f.rgb)).filter((d): d is NonNullable<typeof d> => !!d) });
    }
    const tr = trackUser(samples, H, tracking);
    if (!tr.ok) return { ok: false, reason: tr.reason };
    if (tr.points.length / samples.length < 0.4) return { ok: false, reason: "jogador marcado rastreado em pouco tempo" };
    return { ok: true, frames: othersBoxes(samples, tr.points, H) };
  } catch (e) {
    return { ok: false, reason: `falha na detecção (${e instanceof Error ? e.message.slice(0, 60) : "erro"})` };
  }
}
