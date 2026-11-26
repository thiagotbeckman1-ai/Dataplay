import { execFile } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { PipelineError } from "../errors.ts";
import { wrapLines, type Moment } from "./moments.ts";

const exec = promisify(execFile);
export const W = 1080, H = 1920, FPS = 30;
export type RenderCfg = { fontFile: string; logoFile: string };
export type MaskInput = { file: string; mw: number; mh: number; fps: number };

async function ff(args: string[], cwd: string, timeout = 300_000) {
  try { await exec("ffmpeg", ["-y", "-v", "error", "-nostdin", ...args], { cwd, timeout, maxBuffer: 4 << 20 }); }
  catch (e) {
    const x = e as { stderr?: string; code?: unknown; signal?: string; killed?: boolean; message?: string };
    const err = String(x.stderr ?? "").split("\n").filter(Boolean).slice(-2).join(" | ");
    const why = err || `ffmpeg encerrou sem mensagem (código ${String(x.code)}, sinal ${x.signal ?? "nenhum"}${x.killed ? ", morto por tempo/memória" : ""})`;
    console.error("render_ffmpeg", why.slice(0, 300));
    throw new PipelineError("render_failed", `Falha ao montar o vídeo: ${why.slice(0, 200)}`, true);
  }
}
export async function hasAudio(file: string): Promise<boolean> {
  try { const { stdout } = await exec("ffprobe", ["-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", file], { timeout: 30_000 }); return stdout.trim().length > 0; }
  catch { return false; }
}
const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
export function fitSize(w: number, h: number) { const s = Math.min(W / w, H / h); return { fw: even(w * s), fh: even(h * s) }; }

const ENC = ["-threads", "2", "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p", "-r", String(FPS), "-c:a", "aac", "-b:a", "128k", "-ar", "44100", "-ac", "2"];
const color = (m: Moment) => ({ forte: "0x4ade80", evoluir: "0xfbbf24", tecnica: "0x60a5fa", tatica: "0xa78bfa" } as Record<string, string>)[m.kind] ?? "0xffffff";

/** Um trecho vertical 1080x1920: fundo desfocado, vídeo no centro (com desfoque seletivo), legenda da análise e marca DataPlay. */
export async function renderClip(src: string, out: string, m: Moment, dims: { w: number; h: number }, mask: MaskInput | null, audio: boolean, dir: string, cfg: RenderCfg, idx: number) {
  const dur = Math.round((m.end - m.start) * 100) / 100;
  const { fw, fh } = fitSize(dims.w, dims.h);
  await writeFile(join(dir, `lab${idx}.txt`), m.label);
  await writeFile(join(dir, `cap${idx}.txt`), wrapLines(m.caption, 30));
  const labY = Math.min(H - 400, Math.round((H + fh) / 2) + 50), capY = labY + 70;
  const inputs = ["-ss", String(m.start), "-t", String(dur), "-i", src];
  let next = 1;
  const mi = mask ? next++ : -1;
  if (mask) inputs.push("-f", "rawvideo", "-pix_fmt", "gray", "-video_size", `${mask.mw}x${mask.mh}`, "-framerate", String(mask.fps), "-i", mask.file);
  const li = next++; inputs.push("-i", cfg.logoFile);
  const ai = audio ? -1 : next++; if (!audio) inputs.push("-f", "lavfi", "-t", String(dur), "-i", "anullsrc=r=44100:cl=stereo");

  const f = [
    `[0:v]setsar=1,fps=${FPS},split=2[a][b]`,
    `[a]scale=216:384:force_original_aspect_ratio=increase,crop=216:384,boxblur=6:2,scale=${W}:${H},eq=brightness=-0.18[bg]`,
    mask
      ? `[b]scale=${fw}:${fh},format=yuv420p,split=2[fa][fb];[fb]boxblur=26:4[fbl];[${mi}:v]fps=${FPS},scale=${fw}:${fh},gblur=sigma=5,format=gray[mk];[fa][fbl][mk]maskedmerge[fg]`
      : `[b]scale=${fw}:${fh}[fg]`,
    `[bg][fg]overlay=(W-w)/2:(H-h)/2[v0]`,
    `[v0]drawtext=fontfile=${cfg.fontFile}:textfile=lab${idx}.txt:fontsize=40:fontcolor=${color(m)}:x=(w-text_w)/2:y=${labY}:box=1:boxcolor=black@0.6:boxborderw=16[v1]`,
    `[v1]drawtext=fontfile=${cfg.fontFile}:textfile=cap${idx}.txt:fontsize=46:fontcolor=white:line_spacing=10:x=(w-text_w)/2:y=${capY}:box=1:boxcolor=black@0.6:boxborderw=18[v2]`,
    `[${li}:v]scale=110:-1[lg];[v2][lg]overlay=40:56[v3]`,
    `[v3]drawtext=fontfile=${cfg.fontFile}:text=DataPlay:fontsize=52:fontcolor=white:x=170:y=76:shadowcolor=black@0.7:shadowx=2:shadowy=2[vout]`,
    audio ? `[0:a]afade=t=in:d=0.2,afade=t=out:st=${Math.max(0, dur - 0.4)}:d=0.4,aresample=44100,aformat=channel_layouts=stereo[aout]` : `[${ai}:a]anull[aout]`,
  ].join(";");
  await ff([...inputs, "-filter_complex_threads", "1", "-filter_complex", f, "-map", "[vout]", "-map", "[aout]", "-t", String(dur), ...ENC, out], dir);
}

/** Cartão final com a marca. */
export async function renderOutro(out: string, dir: string, cfg: RenderCfg, seconds = 2.5) {
  const t = (txt: string, size: number, y: number, col = "white") => `drawtext=fontfile=${cfg.fontFile}:text='${txt}':fontsize=${size}:fontcolor=${col}:x=(w-text_w)/2:y=${y}`;
  const f = `[1:v]scale=320:-1[lg];[0:v][lg]overlay=(W-w)/2:700[o];[o]${t("DataPlay", 96, 1060)},${t("Análise de beach tennis com IA", 44, 1200)},${t("Feito a partir de quadros do seu vídeo", 34, 1290, "0x94a3b8")}[vout]`;
  await ff(["-f", "lavfi", "-t", String(seconds), "-i", `color=c=0x0b0f14:s=${W}x${H}:r=${FPS}`, "-i", cfg.logoFile, "-f", "lavfi", "-t", String(seconds), "-i", "anullsrc=r=44100:cl=stereo",
    "-filter_complex", f, "-map", "[vout]", "-map", "2:a", "-t", String(seconds), ...ENC, out], dir);
}

export async function concatClips(files: string[], out: string, dir: string) {
  await writeFile(join(dir, "list.txt"), files.map((f) => `file '${f.replace(/'/g, "'\\''")}'`).join("\n"));
  await ff(["-f", "concat", "-safe", "0", "-i", "list.txt", "-c", "copy", "-movflags", "+faststart", out], dir);
}
