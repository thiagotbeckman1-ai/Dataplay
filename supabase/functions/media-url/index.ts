// URL assinada e curta para ver/baixar a foto da raquete (bucket privado).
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
  let key: string | null = null;
  if (b.kind === "racket") {
    const { data } = await db.from("racket_profiles").select("image_storage_key").eq("id", id).eq("user_id", userId).maybeSingle();
    key = data?.image_storage_key ?? null;
  } else return json({ error: "invalid_body" }, 400);
  if (!key) return json({ error: "not_found" }, 404);
  const { data, error } = await db.storage.from(BUCKET()).createSignedUrl(key, 3600);
  if (error || !data) return json({ error: "internal" }, 500);
  return json({ url: data.signedUrl });
});
