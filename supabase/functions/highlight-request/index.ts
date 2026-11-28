// Pede o vídeo de melhores momentos de uma análise concluída. O worker monta o vídeo em segundo plano.
import { admin, getUserId, json, preflight } from "../_shared/common.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const userId = await getUserId(req);
  if (!userId) return json({ error: "unauthorized" }, 401);
  const b = await req.json().catch(() => ({}));
  const analysisId = typeof b.analysisId === "string" ? b.analysisId : "";
  const blur = b.blurOthers !== false;
  if (!/^[0-9a-f-]{36}$/i.test(analysisId)) return json({ error: "invalid_body" }, 400);

  const db = admin();
  const { data: job } = await db.from("analysis_jobs").select("id, user_id, status, video_id").eq("id", analysisId).maybeSingle();
  if (!job || job.user_id !== userId) return json({ error: "not_found" }, 404);
  if (job.status !== "completed") return json({ error: "analysis_not_ready" }, 409);
  const { data: video } = job.video_id ? await db.from("videos").select("upload_status").eq("id", job.video_id).maybeSingle() : { data: null };
  if (!video || video.upload_status !== "uploaded") return json({ error: "video_expired" }, 410);

  const limit = Number(Deno.env.get("HIGHLIGHT_DAILY_LIMIT") ?? "5");
  const since = new Date(Date.now() - 864e5).toISOString();
  const { count } = await db.from("highlight_videos").select("id", { count: "exact", head: true }).eq("user_id", userId).gte("requested_at", since);
  const { data: cur } = await db.from("highlight_videos").select("id, status").eq("analysis_job_id", analysisId).maybeSingle();
  if (cur && (cur.status === "queued" || cur.status === "processing")) return json({ highlight: cur }); // já em andamento
  if ((count ?? 0) >= limit) return json({ error: "quota_exceeded", limit }, 429);

  const { data: ch } = await db.from("short_style_choices").select("style, voice").eq("user_id", userId).maybeSingle();
  const fresh = { status: "queued", blur_others: blur, style: ch?.style ?? "narrador", voice: ch?.voice ?? "masculina", attempts: 0, locked_at: null, error_code: null, error_message: null, completed_at: null, requested_at: new Date().toISOString() };
  const q = cur
    ? db.from("highlight_videos").update(fresh).eq("id", cur.id)
    : db.from("highlight_videos").insert({ ...fresh, user_id: userId, analysis_job_id: analysisId });
  const { data, error } = await q.select("id, status").single();
  if (error) { console.error("highlight-request", error.code); return json({ error: "internal" }, 500); }
  return json({ highlight: data });
});
