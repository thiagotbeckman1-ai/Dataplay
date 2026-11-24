// Confirma que o arquivo chegou ao Storage, registra retenção e coloca a análise na fila.
import { BUCKET, admin, getUserId, json, preflight } from "../_shared/common.ts";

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
    const key: string = video!.storage_key, slash = key.lastIndexOf("/");
    const { data: found, error } = await db.storage.from(BUCKET()).list(key.slice(0, slash), { search: key.slice(slash + 1), limit: 5 });
    const obj = found?.find((f) => f.name === key.slice(slash + 1));
    if (error || !obj) throw new Error("not_found");
    if (Number((obj.metadata as { size?: number } | null)?.size) > Number(video!.file_size_bytes) * 1.01) throw new Error("size_mismatch");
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
