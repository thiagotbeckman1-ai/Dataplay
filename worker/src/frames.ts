import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { PipelineError } from "./errors";
import { planFrameTimestamps } from "./plan";

const run = promisify(execFile);

export type Frame = { index: number; timestamp: number; jpeg: Buffer };

export async function probeDuration(file: string): Promise<number> {
  try {
    const { stdout } = await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { timeout: 30_000 });
    const d = Number(stdout.trim());
    if (!Number.isFinite(d) || d <= 0) throw new Error("duração inválida");
    return d;
  } catch { throw new PipelineError("invalid_video", "Não foi possível ler o vídeo (arquivo corrompido ou formato não suportado)", false); }
}

export async function extractFrames(file: string, dir: string, duration: number, maxFrames: number, width: number): Promise<Frame[]> {
  const times = planFrameTimestamps(duration, maxFrames);
  if (!times.length) throw new PipelineError("video_too_short", "Vídeo curto demais para análise (mínimo 3 segundos)", false);
  const frames: Frame[] = [];
  for (const [i, t] of times.entries()) {
    const out = join(dir, `f${i}.jpg`);
    try {
      await run("ffmpeg", ["-y", "-v", "error", "-ss", String(t), "-i", file, "-frames:v", "1", "-vf", `scale='min(${width},iw)':-2`, "-q:v", "4", out], { timeout: 60_000 });
      frames.push({ index: i + 1, timestamp: t, jpeg: await readFile(out) });
    } catch { /* quadro isolado que falhou é ignorado; abaixo exigimos um mínimo */ }
  }
  if (frames.length < Math.min(3, times.length)) throw new PipelineError("frame_extraction_failed", "Falha ao extrair quadros do vídeo", false);
  return frames;
}
