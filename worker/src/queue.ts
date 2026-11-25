import type { SupabaseClient } from "@supabase/supabase-js";
import type { Config } from "./config";
import { PipelineError } from "./errors";

export type Job = { id: string; user_id: string; video_id: string | null; attempts: number; tracking?: unknown };

export async function claimJob(db: SupabaseClient, cfg: Config): Promise<Job | null> {
  const { data, error } = await db.rpc("claim_analysis_job", { p_worker: cfg.workerId, p_stale_seconds: cfg.staleSeconds, p_max_attempts: cfg.maxAttempts });
  if (error) throw new Error(`claim falhou: ${error.code ?? "sem código"} ${String(error.message ?? "").slice(0, 120)}`);
  return (data as Job[] | null)?.[0] ?? null;
}

/** Atualiza o progresso e renova o "heartbeat" (locked_at) para o job não ser considerado abandonado. */
export async function setProgress(db: SupabaseClient, jobId: string, progress: number) {
  await db.from("analysis_jobs").update({ progress, locked_at: new Date().toISOString() }).eq("id", jobId).eq("status", "processing");
}

export async function failJob(db: SupabaseClient, cfg: Config, jobId: string, e: PipelineError) {
  const { error } = await db.rpc("fail_analysis_job", { p_job: jobId, p_code: e.code, p_message: e.message, p_retryable: e.retryable, p_max_attempts: cfg.maxAttempts });
  if (error) throw new Error(`fail_analysis_job falhou: ${error.code}`);
}
