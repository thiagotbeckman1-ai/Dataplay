// Apaga uma análise do usuário: arquivos (vídeo e vídeo de melhores momentos) e todos os registros ligados a ela.
// Não devolve créditos (a análise já foi feita). Análises em andamento não podem ser apagadas.
import { admin, BUCKET, getUserId, json, preflight } from "../_shared/common.ts";

const DELETABLE = ["completed", "failed", "cancelled"];

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const userId = await getUserId(req);
  if (!userId) return json({ error: "unauthorized" }, 401);
  const { jobId } = await req.json().catch(() => ({}));
  if (typeof jobId !== "string" || !jobId) return json({ error: "invalid_body" }, 400);

  const db = admin();
  const { data: job } = await db.from("analysis_jobs").select("id, status, video_id").eq("id", jobId).eq("user_id", userId).maybeSingle();
  if (!job) return json({ error: "not_found" }, 404);
  if (!DELETABLE.includes(job.status)) return json({ error: "analysis_active" }, 409);

  const keys: string[] = [];
  if (job.video_id) {
    const { data: v } = await db.from("videos").select("storage_key").eq("id", job.video_id).eq("user_id", userId).maybeSingle();
    if (v?.storage_key) keys.push(v.storage_key);
  }
  const { data: hl } = await db.from("highlight_videos").select("storage_key").eq("analysis_job_id", job.id).eq("user_id", userId);
  for (const h of hl ?? []) if (h.storage_key) keys.push(h.storage_key);

  // Primeiro os arquivos: se falhar, nada no banco é apagado e o usuário pode tentar de novo.
  if (keys.length) {
    const { error } = await db.storage.from(BUCKET()).remove(keys);
    if (error) { console.error("delete-analysis storage", error.message); return json({ error: "internal" }, 502); }
  }
  const { error: e1 } = await db.from("analysis_jobs").delete().eq("id", job.id).eq("user_id", userId); // resultados e vídeos de melhores momentos saem em cascata
  if (e1) { console.error("delete-analysis db", e1.code); return json({ error: "internal" }, 500); }
  if (job.video_id) await db.from("videos").delete().eq("id", job.video_id).eq("user_id", userId);
  return json({ ok: true });
});
