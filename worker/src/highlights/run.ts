import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Config } from "../config.ts";
import { parseTracking } from "../court.ts";
import { PipelineError } from "../errors.ts";
import { probeDuration } from "../frames.ts";
import { log } from "../log.ts";
import { probeSize } from "../sampler.ts";
import type { Storage } from "../storage.ts";
import { boxesAt, expandPolygon, maskFrame, outsideBitmap } from "./mask.ts";
import { pickMoments, type Moment } from "./moments.ts";
import { detectOthers } from "./privacy.ts";
import { concatClips, hasAudio, makeSfx, renderClip, renderOutro, type FxOpts, type RenderCfg } from "./render.ts";
import { END_LINE, HOOK, isStyle, isVoice, phraseKey, reactionKey, replayKey, replayIndexes, replayWindow, STYLES, type StyleId, type VoiceId } from "./styles.ts";

export type HighlightRow = { id: string; user_id: string; analysis_job_id: string; blur_others: boolean; attempts: number; style?: string; voice?: string };
const here = dirname(fileURLToPath(import.meta.url));
const renderCfg = (): RenderCfg => ({
  fontFile: process.env.FONT_FILE ?? "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
  logoFile: process.env.LOGO_FILE ?? join(here, "../../assets/logo.png"),
});
const MASK_W = 320, MASK_FPS = 5, RETENTION_DAYS = 30;

export async function runHighlight(row: HighlightRow, d: { db: SupabaseClient; store: Storage; cfg: Config }) {
  const { db, store, cfg } = d;
  const { data: job } = await db.from("analysis_jobs").select("id, user_id, video_id, tracking, status").eq("id", row.analysis_job_id).maybeSingle();
  if (!job || job.status !== "completed" || job.user_id !== row.user_id) throw new PipelineError("analysis_missing", "Análise indisponível", false);
  const { data: res } = await db.from("analysis_results").select("strengths, improvement_areas").eq("analysis_job_id", job.id).maybeSingle();
  if (!res) throw new PipelineError("analysis_missing", "Resultado da análise indisponível", false);
  const { data: video } = job.video_id ? await db.from("videos").select("storage_key, upload_status").eq("id", job.video_id).maybeSingle() : { data: null };
  if (!video || video.upload_status !== "uploaded") throw new PipelineError("video_expired", "O vídeo original já foi apagado (retenção de 30 dias). Envie de novo para gerar os melhores momentos.", false);

  const dir = await mkdtemp(join(tmpdir(), "dataplay-hl-"));
  try {
    const src = join(dir, "input");
    await store.download(video.storage_key, src);
    const duration = await probeDuration(src);
    const dims = await probeSize(src);
    const styleId: StyleId = isStyle(row.style) ? row.style : "narrador", voice: VoiceId = isVoice(row.voice) ? row.voice : "atlas";
    const st = STYLES[styleId];
    const moments = pickMoments(res, duration, { maxTotal: st.maxTotal });
    if (!moments.length) throw new PipelineError("no_moments", "Esta análise não tem momentos com segundo apontado para montar o vídeo.", false);

    // Privacidade: desfoque ao redor da quadra (só com os 4 cantos marcados) e nos rostos dos outros jogadores (precisa do detector).
    const tracking = parseTracking(job.tracking);
    const poly = row.blur_others && tracking?.corners ? expandPolygon(tracking.corners, 1.1) : null;
    const mh = Math.max(2, Math.round((MASK_W * dims.h) / dims.w));
    const base = outsideBitmap(poly, MASK_W, mh);
    let others: Awaited<ReturnType<typeof detectOthers>> = { ok: false, reason: "desfoque desativado" };
    if (row.blur_others && poly) others = await detectOthers(src, job.tracking, cfg.tracking, Math.max(...moments.map((m) => m.end)));
    const privacy = { requested: row.blur_others, outside_court: !!poly, other_players: others.ok, reason: row.blur_others ? (!poly ? "Sem os 4 cantos da quadra marcados no envio, não foi possível desfocar." : others.ok ? null : `Rostos de outros jogadores não desfocados: ${others.reason}.`) : null };
    const useMask = !!poly;

    const audio = await hasAudio(src);
    const cfgR = renderCfg();
    const sfx = st.sfx ? await makeSfx(dir) : null;
    /** Frase de narração gravada (arquivo no próprio app). Sem voz escolhida ou sem o arquivo, o vídeo sai sem narração. */
    const voiceFile = async (key: string | null): Promise<string | null> => {
      if (!key || voice === "sem_voz") return null;
      const f = join(here, "../../assets/voices", voice, `${key}.mp3`);
      try { await stat(f); return f; } catch { return null; }
    };
    const buildMask = async (m: Moment, tag: string, speed = 1) => {
      if (!useMask) return null;
      const n = Math.ceil((m.end - m.start) * MASK_FPS) + 2;
      const frames = Array.from({ length: n }, (_, k) => maskFrame(base, others.ok ? boxesAt(others.frames, m.start + k / MASK_FPS) : [], MASK_W, mh));
      const file = join(dir, `mask${tag}.raw`);
      await writeFile(file, Buffer.concat(frames));
      return { file, mw: MASK_W, mh, fps: MASK_FPS };
    };
    const replays = new Set(replayIndexes(moments, st.replays));
    const files: string[] = []; let total = 0;
    for (const [i, m] of moments.entries()) {
      const fx: FxOpts = { hook: i === 0 ? HOOK : null, pushIn: st.pushIn, swoosh: sfx?.swoosh ?? null };
      const clipSec = m.end - m.start;
      const nf = await voiceFile(i === 0 ? "abertura" : phraseKey(voice, m, clipSec));
      if (nf) fx.narration = { file: nf, delay: 0.5 };
      else if (replays.has(i)) { // sem outra fala neste trecho: anuncia o replay no final dele
        const rf0 = await voiceFile(reactionKey(voice));
        if (rf0) { const d = await probeDuration(rf0); if (clipSec >= d + 0.5) fx.narration = { file: rf0, delay: Math.max(0.2, clipSec - d - 0.3) }; }
      }
      await renderClip(src, join(dir, `c${i}.mp4`), m, dims, await buildMask(m, String(i)), audio, dir, cfgR, i, fx);
      files.push(`c${i}.mp4`); total += clipSec;
      if (replays.has(i) && replayWindow(m).end - replayWindow(m).start >= 0.8) {
        const w = replayWindow(m), rm: Moment = { ...m, ...w, label: "REPLAY" };
        const rn = await voiceFile(replayKey(voice, m));
        let speed = st.slow;
        if (rn) speed = Math.max(0.3, Math.min(st.slow, (w.end - w.start) / ((await probeDuration(rn)) + 0.4))); // câmera mais lenta se a frase for longa
        const rf: FxOpts = { speed, label: "REPLAY", swoosh: sfx?.impact ?? null, muteOriginal: true };
        if (rn) rf.narration = { file: rn, delay: 0.3 };
        await renderClip(src, join(dir, `r${i}.mp4`), rm, dims, await buildMask(rm, `r${i}`), audio, dir, cfgR, 100 + i, rf);
        files.push(`r${i}.mp4`); total += (w.end - w.start) / speed;
      }
    }
    const endNarr = await voiceFile("fim");
    const outroSec = endNarr ? Math.max(2.5, (await probeDuration(endNarr)) + 0.6) : 2.5;
    await renderOutro(join(dir, "outro.mp4"), dir, cfgR, outroSec, END_LINE, endNarr);
    files.push("outro.mp4");
    const out = join(dir, "final.mp4");
    await concatClips(files, out, dir);

    const key = `highlights/${row.user_id}/${row.id}.mp4`;
    await store.upload(key, out, "video/mp4");
    const size = (await stat(out)).size;
    const totalSec = total + outroSec;
    await db.from("highlight_videos").update({
      status: "completed", storage_key: key, size_bytes: size, duration_seconds: Math.round(totalSec * 10) / 10, moments: moments.map(publicMoment), privacy,
      completed_at: new Date().toISOString(), expires_at: new Date(Date.now() + RETENTION_DAYS * 864e5).toISOString(), locked_at: null, error_code: null, error_message: null,
    }).eq("id", row.id);
    await db.from("notifications").insert({ user_id: row.user_id, kind: "system", title: "Seu vídeo de melhores momentos está pronto", body: "Abra a análise para ver e compartilhar.", url: `/analysis/${row.analysis_job_id}`, analysis_job_id: row.analysis_job_id });
    log("highlight_completed", { id: row.id, clips: moments.length, size, blur: privacy.outside_court, others: privacy.other_players });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
const publicMoment = (m: Moment) => ({ t: m.t, start: m.start, end: m.end, kind: m.kind, skill: m.skill, label: m.label, caption: m.caption });

/** Falha: tenta de novo se for passageira e ainda houver tentativas; senão marca como "failed" com a mensagem para o usuário. */
export async function failHighlight(db: SupabaseClient, row: HighlightRow, e: PipelineError, maxAttempts = 2) {
  const final = !e.retryable || row.attempts >= maxAttempts;
  await db.from("highlight_videos").update(final
    ? { status: "failed", error_code: e.code, error_message: e.message.slice(0, 300), locked_at: null }
    : { status: "queued", error_code: e.code, locked_at: null }).eq("id", row.id);
}
