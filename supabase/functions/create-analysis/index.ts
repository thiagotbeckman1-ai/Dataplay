// Valida plano/limites, reserva crédito de forma atômica e devolve uma URL de upload temporária (R2).
import { PutObjectCommand } from "npm:@aws-sdk/client-s3@3";
import { getSignedUrl } from "npm:@aws-sdk/s3-request-presigner@3";
import { ALLOWED_MIME, BUCKET, admin, getUserId, json, preflight, r2 } from "../_shared/common.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const userId = await getUserId(req);
  if (!userId) return json({ error: "unauthorized" }, 401);

  let b: any;
  try { b = await req.json(); } catch { return json({ error: "invalid_body" }, 400); }
  const { idempotencyKey, title, analysisType, filename, mimeType, sizeBytes, durationSeconds } = b ?? {};
  if (!idempotencyKey || !title || !analysisType || !mimeType || !(sizeBytes > 0)) {
    return json({ error: "invalid_body" }, 400);
  }
  if (!ALLOWED_MIME.includes(mimeType)) return json({ error: "unsupported_format" }, 422);

  const db = admin();
  // Plano ativo (Pro/Day Use válidos agora) ou gratuito; expiração avaliada no servidor.
  const { data: sub } = await db.from("subscriptions").select("plan_code, expires_at")
    .eq("user_id", userId).eq("status", "active")
    .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  const { data: plan } = await db.from("plans").select("*").eq("code", sub?.plan_code ?? "free").single();
  if (!plan) return json({ error: "plan_not_found" }, 500);

  if (sizeBytes > plan.max_video_mb * 1024 * 1024) return json({ error: "video_too_large", maxMb: plan.max_video_mb }, 422);
  if (durationSeconds && durationSeconds > plan.max_video_seconds) {
    return json({ error: "video_too_long", maxSeconds: plan.max_video_seconds }, 422);
  }

  const storageKey = `videos/${userId}/${crypto.randomUUID()}`;
  const { data, error } = await db.rpc("create_analysis_job", {
    p_user: userId, p_key: idempotencyKey, p_type: analysisType, p_title: String(title).slice(0, 120),
    p_filename: filename ?? null, p_mime: mimeType, p_size: sizeBytes,
    p_duration: durationSeconds ?? null, p_storage_key: storageKey,
  });
  if (error) {
    if (error.message.includes("insufficient_credits")) return json({ error: "insufficient_credits" }, 402);
    console.error("create_analysis_job", error.code);
    return json({ error: "internal" }, 500);
  }
  const row = data[0];

  const { data: video } = await db.from("videos").select("storage_key").eq("id", row.video_id).single();
  const uploadUrl = await getSignedUrl(
    r2(), new PutObjectCommand({ Bucket: BUCKET(), Key: video!.storage_key, ContentType: mimeType }),
    { expiresIn: 900 },
  );
  return json({ jobId: row.job_id, uploadUrl, duplicated: row.duplicated });
});
