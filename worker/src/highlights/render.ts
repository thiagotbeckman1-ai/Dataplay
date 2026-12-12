import { execFile } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { PipelineError } from "../errors.ts";
import { wrapLines, type Moment } from "./moments.ts";

const exec = promisify(execFile);
export const W = 1080, H = 1920, FPS = 30;
export type RenderCfg = { fontFile: string; logoFile: string };
export type FxOpts = { speed?: number; hook?: string | null; pushIn?: number; narration?: { file: string; delay: number } | null; swoosh?: string | null; label?: string | null; muteOriginal?: boolean };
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
export async function renderClip(src: string, out: string, m: Moment, dims: { w: number; h: number }, mask: MaskInput | null, audio: boolean, dir: string, cfg: RenderCfg, idx: number, fx: FxOpts = {}) {
  const speed = fx.speed ?? 1;
  const srcDur = Math.round((m.end - m.start) * 100) / 100, dur = Math.round((srcDur / speed) * 100) / 100;
  if (!(srcDur >= 0.3)) throw new Error(`trecho inválido (${m.start.toFixed(2)}s a ${m.end.toFixed(2)}s)`);
  const { fw, fh } = fitSize(dims.w, dims.h);
  await writeFile(join(dir, `lab${idx}.txt`), fx.label ?? m.label);
  await writeFile(join(dir, `cap${idx}.txt`), wrapLines(m.caption, 30));
  const labY = Math.min(H - 400, Math.round((H + fh) / 2) + 50), capY = labY + 70;
  // Vídeo maior que o tamanho final (ex.: 4K do celular): primeiro corta o trecho já reduzido, numa passada leve.
  // Aplicar os efeitos direto no 4K estourava a memória do servidor (1 GB) e o ffmpeg era morto (SIGKILL).
  // A cópia leva só a imagem: o áudio recodificado nela quebrava o ffmpeg do servidor ("Numerical result out of range"),
  // então o som continua vindo direto do vídeo original.
  let clipSrc = src, clipStart = m.start;
  if (dims.w * dims.h > fw * fh * 1.2) {
    clipSrc = join(dir, `pre${idx}.mp4`); clipStart = 0;
    await ff(["-ss", String(m.start), "-t", String(srcDur), "-threads", "2", "-i", src, "-map", "0:v:0", "-an", "-vf", `scale=${fw}:${fh}`,
      "-threads", "2", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "17", "-pix_fmt", "yuv420p", clipSrc], dir);
  }
  const inputs = ["-ss", String(clipStart), "-t", String(srcDur), "-threads", "2", "-i", clipSrc];
  let next = 1;
  const mi = mask ? next++ : -1;
  if (mask) inputs.push("-f", "rawvideo", "-pix_fmt", "gray", "-video_size", `${mask.mw}x${mask.mh}`, "-framerate", String(mask.fps), "-i", mask.file);
  const li = next++; inputs.push("-i", cfg.logoFile);
  const useOrig = audio && !fx.muteOriginal && speed === 1;
  const oa = useOrig && clipSrc !== src ? next++ : 0;
  if (oa) inputs.push("-ss", String(m.start), "-t", String(srcDur), "-vn", "-i", src);
  const ai = useOrig ? -1 : next++; if (!useOrig) inputs.push("-f", "lavfi", "-t", String(dur), "-i", "anullsrc=r=44100:cl=stereo");
  const ni = fx.narration ? next++ : -1; if (fx.narration) inputs.push("-i", fx.narration.file);
  const si = fx.swoosh ? next++ : -1; if (fx.swoosh) inputs.push("-i", fx.swoosh);

  const f = [
    // Reduz logo após decodificar (vídeo 4K do celular estourava a memória); o resto já trabalha no tamanho final.
    `[0:v]scale=${fw}:${fh},setpts=PTS/${speed},setsar=1,fps=${FPS},split=2[a][b]`,
    `[a]scale=216:384:force_original_aspect_ratio=increase,crop=216:384,boxblur=6:2,scale=${W}:${H},eq=brightness=-0.18[bg]`,
    mask
      ? `[b]format=yuv420p,split=2[fa][fb];[fb]boxblur=26:4[fbl];[${mi}:v]setpts=PTS/${speed},fps=${FPS},scale=${fw}:${fh},gblur=sigma=5,format=gray[mk];[fa][fbl][mk]maskedmerge[fg]`
      : `[b]null[fg]`,
    fx.pushIn ? `[fg]scale=w='trunc(${fw}*(1+${fx.pushIn}*t/${dur})/2)*2':h='trunc(${fh}*(1+${fx.pushIn}*t/${dur})/2)*2':eval=frame,crop=${fw}:${fh}[fgz]` : `[fg]null[fgz]`,
    `[bg][fgz]overlay=(W-w)/2:(H-h)/2[v0]`,
    `[v0]drawtext=fontfile=${cfg.fontFile}:expansion=none:textfile=lab${idx}.txt:fontsize=40:fontcolor=${color(m)}:x=(w-text_w)/2:y=${labY}:box=1:boxcolor=black@0.6:boxborderw=16[v1]`,
    `[v1]drawtext=fontfile=${cfg.fontFile}:expansion=none:textfile=cap${idx}.txt:fontsize=46:fontcolor=white:line_spacing=10:x=(w-text_w)/2:y=${capY}:box=1:boxcolor=black@0.6:boxborderw=18[v2]`,
    `[${li}:v]scale=110:-1[lg];[v2][lg]overlay=40:56[v3]`,
    `[v3]drawtext=fontfile=${cfg.fontFile}:expansion=none:text=DataPlay:fontsize=52:fontcolor=white:x=170:y=76:shadowcolor=black@0.7:shadowx=2:shadowy=2[v4]`,
    fx.hook ? `[v4]drawtext=fontfile=${cfg.fontFile}:expansion=none:textfile=hook${idx}.txt:fontsize=64:fontcolor=white:line_spacing=12:x=(w-text_w)/2:y=300:box=1:boxcolor=0xe11d48@0.85:boxborderw=22:enable='lt(t,2.2)'[vout]` : `[v4]null[vout]`,
    useOrig ? `[${oa}:a]afade=t=in:d=0.2,afade=t=out:st=${Math.max(0, dur - 0.4)}:d=0.4,aresample=44100,aformat=channel_layouts=stereo,volume=${fx.narration ? 0.5 : 1}[ao]` : `[${ai}:a]aformat=channel_layouts=stereo[ao]`,
    ...(fx.narration ? [`[${ni}:a]aresample=44100,aformat=channel_layouts=stereo,adelay=${Math.round(fx.narration.delay * 1000)}:all=1,volume=1.6[an]`] : []),
    ...(fx.swoosh ? [`[${si}:a]aresample=44100,aformat=channel_layouts=stereo,volume=0.5[as]`] : []),
    `[ao]${fx.narration ? "[an]" : ""}${fx.swoosh ? "[as]" : ""}amix=inputs=${1 + (fx.narration ? 1 : 0) + (fx.swoosh ? 1 : 0)}:duration=first:normalize=0,alimiter=limit=0.95[aout]`,
  ].join(";");
  if (fx.hook) await writeFile(join(dir, `hook${idx}.txt`), wrapLines(fx.hook, 20));
  await ff([...inputs, "-filter_complex_threads", "1", "-filter_complex", f, "-map", "[vout]", "-map", "[aout]", "-t", String(dur), ...ENC, out], dir);
}

/** Cartão final com a marca. */
export async function renderOutro(out: string, dir: string, cfg: RenderCfg, seconds = 2.5, endLine = "Análise de beach tennis com IA", narration: string | null = null) {
  await writeFile(join(dir, "end.txt"), wrapLines(endLine, 24));
  const t = (txt: string, size: number, y: number, col = "white") => `drawtext=fontfile=${cfg.fontFile}:expansion=none:text='${txt}':fontsize=${size}:fontcolor=${col}:x=(w-text_w)/2:y=${y}`;
  const f = `[1:v]scale=260:-1[lg];[0:v][lg]overlay=(W-w)/2:560[o];[o]drawtext=fontfile=${cfg.fontFile}:expansion=none:textfile=end.txt:fontsize=56:fontcolor=white:line_spacing=14:x=(w-text_w)/2:y=900,${t("DataPlay", 84, 1280)},${t("Análise de beach tennis com IA", 38, 1390, "0x94a3b8")}[vout]`;
  const aud = narration ? ["-i", narration] : ["-f", "lavfi", "-t", String(seconds), "-i", "anullsrc=r=44100:cl=stereo"];
  await ff(["-f", "lavfi", "-t", String(seconds), "-i", `color=c=0x0b0f14:s=${W}x${H}:r=${FPS}`, "-i", cfg.logoFile, ...aud,
    "-filter_complex", `${f};[2:a]aresample=44100,aformat=channel_layouts=stereo,adelay=300:all=1,apad[oa]`, "-map", "[vout]", "-map", "[oa]", "-t", String(seconds), ...ENC, out], dir);
}

export async function concatClips(files: string[], out: string, dir: string) {
  await writeFile(join(dir, "list.txt"), files.map((f) => `file '${f.replace(/'/g, "'\\''")}'`).join("\n"));
  await ff(["-f", "concat", "-safe", "0", "-i", "list.txt", "-c", "copy", "-movflags", "+faststart", out], dir);
}

/** Efeitos sonoros sintetizados (sem arquivos de terceiros): swoosh de transição e impacto grave. */
export async function makeSfx(dir: string): Promise<{ swoosh: string; impact: string }> {
  await ff(["-f", "lavfi", "-i", "anoisesrc=d=0.45:c=pink:r=44100", "-af", "highpass=f=700,lowpass=f=7000,afade=t=in:d=0.3,afade=t=out:st=0.25:d=0.2,volume=0.8", "swoosh.wav"], dir, 30_000);
  await ff(["-f", "lavfi", "-i", "sine=f=60:d=0.4:r=44100", "-af", "afade=t=out:st=0.05:d=0.35,volume=1.5", "impact.wav"], dir, 30_000);
  return { swoosh: join(dir, "swoosh.wav"), impact: join(dir, "impact.wav") };
}
