import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Analyzer } from "./ai/types";
import type { Config } from "./config";
import { PipelineError } from "./errors";
import { withTimestamps } from "./evidence";
import { extractFrames, probeDuration } from "./frames";
import { buildMetrics } from "./metrics";
import { setProgress, type Job } from "./queue";
import { AnalysisSchema } from "./schema";
import type { Storage } from "./storage";
import { athleteSummary } from "./athlete";
import { measureMovement, releaseDetector, type MeasureResult } from "./measure.ts";
import { parseTracking } from "./court.ts";
import { playerMarkerText } from "./movement.ts";
import { log } from "./log";
import { pickPoseMoments } from "./pose.ts";
import { analyzePose, type PoseResult } from "./poseRun.ts";
import { probeSize } from "./sampler.ts";

export async function runPipeline(job: Job, d: { db: SupabaseClient; store: Storage; analyzer: Analyzer; cfg: Config }) {
  const { db, store, analyzer, cfg } = d;
  if (!job.video_id) throw new PipelineError("video_missing", "Vídeo removido antes do processamento", false);
  const dir = await mkdtemp(join(tmpdir(), "dataplay-"));
  try {
    const { data: video } = await db.from("videos").select("storage_key, upload_status").eq("id", job.video_id).maybeSingle();
    if (!video || video.upload_status !== "uploaded") throw new PipelineError("video_missing", "Vídeo indisponível", false);

    await setProgress(db, job.id, 5);
    const file = join(dir, "input");
    await store.download(video.storage_key, file);

    await setProgress(db, job.id, 25);
    const duration = await probeDuration(file);
    const frames = await extractFrames(file, dir, duration, cfg.maxFrames, cfg.frameWidth);
    await setProgress(db, job.id, 45);

    // Mapa de calor e distância (opcional: só se o usuário marcou a quadra e o jogador). Falha aqui nunca derruba a análise.
    let move: MeasureResult | null = null;
    const parsedTracking = job.tracking ? parseTracking(job.tracking) : null;
    const marker = parsedTracking ? playerMarkerText(parsedTracking) : null;
    if (parsedTracking) {
      move = await measureMovement(file, job.tracking, cfg.tracking, (fr) => { void setProgress(db, job.id, 45 + Math.round(fr * 30)).catch(() => undefined); }, duration);
      await setProgress(db, job.id, 78);
      log("movement_measured", { jobId: job.id, ok: move.ok });
    }

    const { data: profile } = await db.from("profiles").select("skill_level, dominant_hand, play_position, play_style, play_frequency, competition_level, injuries, injury_status, injury_notes, health_consent_at").eq("id", job.user_id).maybeSingle();
    const raw = await analyzer.analyze(frames, { skillLevel: profile?.skill_level ?? null, dominantHand: profile?.dominant_hand ?? null, durationSeconds: duration, athlete: athleteSummary(profile), movement: move?.ok ? move.summary : marker });
    await setProgress(db, job.id, 85);

    const parsed = AnalysisSchema.safeParse(raw.json);
    if (!parsed.success) throw new PipelineError("ai_invalid_output", "Resposta da IA fora do formato esperado", true);
    const r = parsed.data;
    const f = frames.map(({ index, timestamp }) => ({ index, timestamp }));
    const strengths = withTimestamps(r.strengths, f), improvements = withTimestamps(r.improvement_areas, f), technical = withTimestamps(r.technical_findings, f);

    // Esqueleto do corpo nos lances apontados (precisa do jogador rastreado). Falha aqui nunca derruba a análise.
    let pose: PoseResult | null = null;
    if (move?.ok) {
      await releaseDetector();
      const moments = pickPoseMoments([{ items: technical, label: "Técnica" }, { items: strengths, label: "Ponto forte" }, { items: improvements, label: "Para evoluir" }], duration);
      pose = await analyzePose(file, await probeSize(file), move.boxes, moments, cfg.pose);
      log("pose_measured", { jobId: job.id, ok: pose.ok, moments: pose.ok ? pose.moments.length : 0 });
      await setProgress(db, job.id, 95);
    }

    const result = {
      summary: r.summary,
      strengths, improvement_areas: improvements, technical_findings: technical,
      tactical_findings: withTimestamps(r.tactical_findings, f),
      exercises: r.exercises,
      metrics: buildMetrics({ durationSeconds: duration, framesAnalyzed: frames.length, movement: move?.ok ? move.movement : null, movementReason: move && !move.ok ? move.reason : undefined, pose }),
      confidence_notes: [
        `Análise feita a partir de ${frames.length} quadros amostrados do vídeo, não do vídeo contínuo.`,
        move?.ok
          ? `Movimentação medida por rastreamento a ${move.fps} quadros/s nos primeiros ${move.analyzedSeconds}s do vídeo, pela posição dos pés. A precisão depende de câmera parada e da marcação correta dos cantos da quadra; jogadas com oclusão podem ficar de fora. Velocidade do saque e contagem de golpes não foram medidas.`
          : "Velocidade, contagem de golpes e movimentação contínua não foram medidas.",
        ...(pose?.ok ? ["Ângulos do corpo estimados por um modelo de pose a partir de uma única câmera: são aproximações, úteis para acompanhar sua evolução, não medidas de laboratório."] : []),
        ...r.confidence_notes,
      ],
      model_version: raw.model,
    };

    const { error } = await db.rpc("complete_analysis_job", { p_job: job.id, p_result: result });
    if (error) throw new PipelineError("save_failed", "Não foi possível salvar o resultado", true);
    // Uso real de IA: base do modelo de custos (falha aqui não invalida a análise já concluída).
    const { error: ue } = await db.from("analysis_usage").upsert({ analysis_job_id: job.id, user_id: job.user_id, model: raw.model, frames: frames.length, video_seconds: duration, input_tokens: raw.inputTokens ?? null, output_tokens: raw.outputTokens ?? null });
    if (ue) log("usage_save_failed", { jobId: job.id, code: ue.code });
    log("job_completed", { jobId: job.id, frames: frames.length, inputTokens: raw.inputTokens, outputTokens: raw.outputTokens });
  } finally {
    await rm(dir, { recursive: true, force: true }); // limpa arquivos temporários sempre
  }
}
