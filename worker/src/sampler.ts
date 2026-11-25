import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { PipelineError } from "./errors.ts";

const run = promisify(execFile);

/** Dimensões do vídeo já com a rotação aplicada (celulares gravam em pé com metadado de rotação). */
export async function probeSize(file: string): Promise<{ w: number; h: number }> {
  try {
    const { stdout } = await run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:stream_tags=rotate:stream_side_data=rotation", "-of", "json", file], { timeout: 30_000 });
    const s = JSON.parse(stdout).streams?.[0];
    let { width: w, height: h } = s;
    const rot = Math.abs(Number(s.side_data_list?.find((d: { rotation?: number }) => d.rotation !== undefined)?.rotation ?? s.tags?.rotate ?? 0)) % 180;
    if (rot === 90) [w, h] = [h, w];
    if (!(w > 0 && h > 0)) throw new Error("dimensões inválidas");
    return { w, h };
  } catch { throw new PipelineError("invalid_video", "Não foi possível ler as dimensões do vídeo", false); }
}

/** Lê o vídeo a `fps` quadros/s em RGB cru, já no quadrado letterbox size×size (sem decodificar JPEG em JS). */
export async function* sampleRaw(file: string, fps: number, size: number, maxSeconds: number, startSeconds = 0): AsyncGenerator<{ t: number; rgb: Uint8Array }> {
  const frameBytes = size * size * 3;
  const vf = `fps=${fps},scale=${size}:${size}:force_original_aspect_ratio=decrease,pad=${size}:${size}:(ow-iw)/2:(oh-ih)/2:color=black`;
  const p = spawn("ffmpeg", ["-v", "error", ...(startSeconds > 0 ? ["-ss", String(startSeconds)] : []), "-t", String(maxSeconds), "-i", file, "-vf", vf, "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"], { stdio: ["ignore", "pipe", "ignore"] });
  let buf = Buffer.alloc(0), i = 0, exitCode: number | null = null;
  p.on("close", (c: number | null) => { exitCode = c ?? 0; });
  for await (const chunk of p.stdout) {
    buf = Buffer.concat([buf, chunk as Buffer]);
    while (buf.length >= frameBytes) {
      yield { t: startSeconds + i / fps, rgb: new Uint8Array(buf.subarray(0, frameBytes)) };
      buf = buf.subarray(frameBytes); i++;
    }
  }
  await new Promise((r) => (exitCode !== null ? r(null) : p.once("close", () => r(null))));
  if (i === 0) throw new PipelineError("frame_extraction_failed", "Falha ao ler quadros do vídeo para rastreamento", false);
}
