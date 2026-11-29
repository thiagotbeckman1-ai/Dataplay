// Apaga uma raquete pesquisada pelo usuário: a foto no Storage (bucket privado) e o registro. Não devolve o uso do limite diário.
import { admin, BUCKET, getUserId, json, preflight } from "../_shared/common.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const userId = await getUserId(req);
  if (!userId) return json({ error: "unauthorized" }, 401);
  const { id } = await req.json().catch(() => ({}));
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "invalid_body" }, 400);

  const db = admin();
  const { data: row } = await db.from("racket_profiles").select("id, image_storage_key").eq("id", id).eq("user_id", userId).maybeSingle();
  if (!row) return json({ error: "not_found" }, 404);

  // Primeiro a foto: se falhar, nada no banco é apagado e o usuário pode tentar de novo.
  // Só remove o arquivo se for do próprio usuário e se nenhuma outra raquete dele usar a mesma foto.
  const key = row.image_storage_key;
  if (key && key.startsWith(`racket-images/${userId}/`)) {
    const { count } = await db.from("racket_profiles").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("image_storage_key", key).neq("id", id);
    if (!count) {
      const { error } = await db.storage.from(BUCKET()).remove([key]);
      if (error) { console.error("racket-delete storage", error.message); return json({ error: "internal" }, 502); }
    }
  }
  const { error } = await db.from("racket_profiles").delete().eq("id", id).eq("user_id", userId);
  if (error) { console.error("racket-delete db", error.code); return json({ error: "internal" }, 500); }
  return json({ ok: true });
});
