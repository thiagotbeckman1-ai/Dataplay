// URL assinada e curta para ver/baixar a foto da raquete ou o vídeo de melhores momentos (bucket privado).
import { BUCKET, admin, getUserId, json, preflight } from "../_shared/common.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const userId = await getUserId(req);
  if (!userId) return json({ error: "unauthorized" }, 401);
  const b = await req.json().catch(() => ({}));
  const id = typeof b.id === "string" ? b.id : "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "invalid_body" }, 400);
  const db = admin();
  let key: string | null = null, download: string | undefined;
  if (b.kind === "racket") {
    const { data } = await db.from("racket_profiles").select("image_storage_key").eq("id", id).eq("user_id", userId).maybeSingle();
    key = data?.image_storage_key ?? null;
  } else if (b.kind === "highlight") {
    const { data } = await db.from("highlight_videos").select("storage_key, status").eq("id", id).eq("user_id", userId).maybeSingle();
    key = data?.status === "completed" ? data.storage_key ?? null : null;
    if (b.download) {
      const base = typeof b.filename === "string" ? b.filename.replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().replace(/\.mp4$/i, "").slice(0, 60) : "";
      download = `${base || "dataplay-melhores-momentos"}.mp4`;
    }
  } else return json({ error: "invalid_body" }, 400);
  if (!key) return json({ error: "not_found" }, 404);
  const { data, error } = await db.storage.from(BUCKET()).createSignedUrl(key, 3600, download ? { download } : undefined);
  if (error || !data) return json({ error: "internal" }, 500);
  return json({ url: data.signedUrl });
});
