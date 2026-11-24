// Confirma que o arquivo chegou ao R2, registra retenção e coloca a análise na fila.
import { HeadObjectCommand } from "npm:@aws-sdk/client-s3@3";
import { BUCKET, admin, getUserId, json, preflight, r2 } from "../_shared/common.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const userId = await getUserId(req);
  if (!userId) return json({ error: "unauthorized" }, 401);

  const { jobId } = await req.json().catch(() => ({}));
  if (!jobId) return json({ error: "invalid_body" }, 400);

  const db = admin();
  const { data: job } = await db.from("analysis_jobs").select("id, status, video_id")
    .eq("id", jobId).eq("user_id", userId).maybeSingle();
  if (!job) return json({ error: "not_found" }, 404);
  if (job.status !== "awaiting_upload") return json({ ok: true, status: job.status }); // idempotente

  const { data: video } = await db.from("videos").select("storage_key, file_size_bytes").eq("id", job.video_id).single();
  try {
    const head = await r2().send(new HeadObjectCommand({ Bucket: BUCKET(), Key: video!.storage_key }));
    if (Number(head.ContentLength) > Number(video!.file_size_bytes) * 1.01) throw new Error("size_mismatch");
  } catch {
    return json({ error: "upload_not_found" }, 409);
  }

  const days = Number(Deno.env.get("VIDEO_RETENTION_DAYS") ?? "30");
  await db.from("videos").update({
    upload_status: "uploaded", retention_expires_at: new Date(Date.now() + days * 864e5).toISOString(),
  }).eq("id", job.video_id);
  await db.from("analysis_jobs").update({ status: "queued" }).eq("id", job.id);
  return json({ ok: true, status: "queued" });
});
