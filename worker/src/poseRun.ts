import { spawn } from "node:child_process";
import { log } from "./log.ts";
import { boxAt, cropRect, decodeSimcc, drawSkeleton, IN_H, IN_W, momentMetrics, resample, toFrame, toTensor, type Box01, type FramePose, type Frame, type Kp, type MomentPose } from "./pose.ts";

export type PoseCfg = { modelPath?: string; minScore: number; fps: number; windowS: number };
export type PoseShot = MomentPose & { image: string | null }; // image: JPEG em data URL (foto do lance com o esqueleto)
export type PoseResult = { ok: true; moments: PoseShot[]; tried: number } | { ok: false; reason: string };

type PoseModel = { infer(t: Float32Array): Promise<{ x: ArrayLike<number>; y: ArrayLike<number>; k: number; wx: number; wy: number }>; release(): Promise<void> };

async function loadPose(path: string): Promise<PoseModel | null> {
  let ort: any;
  try { const name = "onnxruntime-node"; ort = await import(name); } catch { return null; }
  const session = await ort.InferenceSession.create(path);
  const input = session.inputNames[0];
  return {
    async infer(t) {
      const res = await session.run({ [input]: new ort.Tensor("float32", t, [1, 3, IN_H, IN_W]) });
      // As saídas SimCC: [1, K, 384] (x) e [1, K, 512] (y). Identifica pelo tamanho, não pelo nome.
      const outs = Object.values(res) as { data: Float32Array; dims: number[] }[];
      const ox = outs.find((o) => o.dims[2] === IN_W * 2), oy = outs.find((o) => o.dims[2] === IN_H * 2);
      if (!ox || !oy) throw new Error(`saída inesperada do modelo de pose: ${outs.map((o) => o.dims.join("x")).join(", ")}`);
      return { x: ox.data, y: oy.data, k: ox.dims[1], wx: ox.dims[2], wy: oy.dims[2] };
    },
    async release() { try { await session.release?.(); } catch { /* ignora */ } },
  };
}

/** Quadros de uma janela do vídeo em RGB cru, numa largura de até 1920 px (o jogador costuma ser pequeno na imagem). */
async function* sampleWindow(file: string, start: number, dur: number, fps: number, w: number, h: number): AsyncGenerator<{ t: number; frame: Frame }> {
  const bytes = w * h * 3;
  const p = spawn("ffmpeg", ["-v", "error", "-ss", String(Math.max(0, start)), "-t", String(dur), "-threads", "2", "-i", file, "-vf", `fps=${fps},scale=${w}:${h}`, "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"], { stdio: ["ignore", "pipe", "ignore"] });
  let buf = Buffer.alloc(0), i = 0;
  for await (const chunk of p.stdout) {
    buf = Buffer.concat([buf, chunk as Buffer]);
    while (buf.length >= bytes) { yield { t: Math.max(0, start) + i / fps, frame: { w, h, rgb: new Uint8Array(buf.subarray(0, bytes)) } }; buf = buf.subarray(bytes); i++; }
  }
}

/** JPEG "padrão" (com cabeçalho JFIF): leitores simples, como o gerador de PDF do app, exigem esse cabeçalho. */
export function withJfif(jpg: Buffer): Buffer {
  if (jpg.length < 4 || jpg[0] !== 0xff || jpg[1] !== 0xd8 || (jpg[2] === 0xff && jpg[3] === 0xe0)) return jpg;
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00]);
  return Buffer.concat([jpg.subarray(0, 2), app0, jpg.subarray(2)]);
}

function encodeJpeg(img: Frame): Promise<string | null> {
  return new Promise((resolve) => {
    const p = spawn("ffmpeg", ["-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${img.w}x${img.h}`, "-i", "pipe:0", "-frames:v", "1", "-q:v", "6", "-pix_fmt", "yuvj420p", "-flags", "+bitexact", "-fflags", "+bitexact", "-f", "image2pipe", "-vcodec", "mjpeg", "pipe:1"], { stdio: ["pipe", "pipe", "ignore"] });
    const parts: Buffer[] = [];
    p.stdout.on("data", (c: Buffer) => parts.push(c));
    p.on("close", (code) => resolve(code === 0 && parts.length ? `data:image/jpeg;base64,${withJfif(Buffer.concat(parts)).toString("base64")}` : null));
    p.on("error", () => resolve(null));
    p.stdin.end(Buffer.from(img.rgb));
  });
}

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
const SHOT_H = 420; // altura da foto do lance

/** Analisa a pose do jogador marcado em cada momento. NUNCA lança: falha vira "indisponível" e a análise segue. */
export async function analyzePose(file: string, dims: { w: number; h: number }, boxes: Box01[], moments: { t: number; skill: string; label: string }[], cfg: PoseCfg): Promise<PoseResult> {
  if (!cfg.modelPath) return { ok: false, reason: "Modelo de pose não configurado neste servidor." };
  if (!moments.length) return { ok: false, reason: "A análise não apontou lances de saque, smash, voleio, devolução ou defesa com o segundo do vídeo." };
  if (!boxes.length) return { ok: false, reason: "O jogador não foi rastreado no vídeo." };
  let model: PoseModel | null = null;
  try {
    model = await loadPose(cfg.modelPath);
    if (!model) return { ok: false, reason: "Biblioteca do modelo de pose indisponível neste servidor." };
    const scale = Math.min(1, 1920 / Math.max(dims.w, dims.h)), fw = even(dims.w * scale), fh = even(dims.h * scale);
    const shots: PoseShot[] = [];
    for (const m of moments) {
      const poses: FramePose[] = [];
      const crops: { img: Frame; kps: Kp[] }[] = [];
      for await (const { t, frame } of sampleWindow(file, m.t - cfg.windowS, cfg.windowS * 2, cfg.fps, fw, fh)) {
        const b = boxAt(boxes, t);
        if (!b) { poses.push({ t, kps: [] }); crops.push({ img: { w: 0, h: 0, rgb: new Uint8Array() }, kps: [] }); continue; }
        const r = cropRect(b, fw, fh);
        const o = await model.infer(toTensor(resample(frame, r, IN_W, IN_H)));
        const kps = toFrame(decodeSimcc(o.x, o.y, o.k, o.wx, o.wy), r);
        poses.push({ t, kps });
        // Guarda só o recorte ao redor do jogador (pouca memória) para a foto do lance.
        const sr = cropRect(b, fw, fh, 1.6), sh = SHOT_H, sw = even((sr.w / sr.h) * sh), k = sh / sr.h;
        crops.push({ img: { w: sw, h: sh, rgb: resample(frame, sr, sw, sh) }, kps: kps.map((p) => ({ x: (p.x - sr.x) * k, y: (p.y - sr.y) * k, s: p.s })) });
      }
      const met = momentMetrics(poses, m.skill, cfg.minScore);
      if (!met) continue;
      const shot = crops[met.keyIndex];
      let image: string | null = null;
      if (shot?.img.w) { drawSkeleton(shot.img, shot.kps, cfg.minScore); image = await encodeJpeg(shot.img); }
      shots.push({ ...m, ...met, image });
    }
    if (!shots.length) return { ok: false, reason: "Não foi possível identificar o corpo do jogador com confiança nos lances apontados (jogador pequeno, cortado ou encoberto)." };
    return { ok: true, moments: shots, tried: moments.length };
  } catch (e) {
    log("pose_failed", { error: e instanceof Error ? e.message.slice(0, 120) : "erro" });
    return { ok: false, reason: "Falha na análise do corpo do jogador." };
  } finally {
    await model?.release();
  }
}
