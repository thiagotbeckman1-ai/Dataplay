// Cancela uma análise cujo upload falhou ou foi interrompido e devolve o crédito reservado.
import { admin, getUserId, json, preflight } from "../_shared/common.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const userId = await getUserId(req);
  if (!userId) return json({ error: "unauthorized" }, 401);
  const { jobId } = await req.json().catch(() => ({}));
  if (!jobId) return json({ error: "invalid_body" }, 400);

  const db = admin();
  const { data: job } = await db.from("analysis_jobs").select("id, status, video_id").eq("id", jobId).eq("user_id", userId).maybeSingle();
  if (!job) return json({ error: "not_found" }, 404);
  if (job.status !== "awaiting_upload") return json({ ok: true, status: job.status }); // só cancela antes do envio terminar

  await db.from("analysis_jobs").update({ status: "cancelled", completed_at: new Date().toISOString() }).eq("id", job.id);
  if (job.video_id) await db.from("videos").update({ upload_status: "failed" }).eq("id", job.video_id);
  const { error } = await db.rpc("settle_analysis_job", { p_job: job.id, p_outcome: "refund" });
  if (error) { console.error("settle", error.code); return json({ error: "internal" }, 500); }
  return json({ ok: true, status: "cancelled" });
});
