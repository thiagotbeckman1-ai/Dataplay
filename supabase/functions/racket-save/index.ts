// Salva a raquete confirmada pelo usuário e calcula a avaliação NO SERVIDOR (nota, motivos, alternativas).
import { admin, getUserId, json, preflight } from "../_shared/common.ts";
import { evaluateRacket, LEVELS, validateRacketInput, type Level } from "../_shared/racket.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const userId = await getUserId(req);
  if (!userId) return json({ error: "unauthorized" }, 401);

  const b = await req.json().catch(() => ({}));
  const v = validateRacketInput(b);
  if (!v.ok) return json({ error: v.error }, 400);
  const imageKey = typeof b.imageKey === "string" && b.imageKey.startsWith(`racket-images/${userId}/`) ? b.imageKey : null;
  const source = b.source === "ai" ? "ai" : "manual";
  const confidence = ["alta", "media", "baixa"].includes(b.confidence) ? b.confidence : null;

  let srcUrl: string | null = null;
  try { const u = new URL(String(b.specSource)); if (u.protocol === "https:") srcUrl = u.toString().slice(0, 500); } catch { /* sem fonte */ }

  const db = admin();
  const { data: profile } = await db.from("profiles").select("skill_level").eq("id", userId).maybeSingle();
  const level = LEVELS.includes(profile?.skill_level) ? (profile!.skill_level as Level) : null;
  const { data: catalog } = await db.from("racket_catalog").select("brand, model, shape, balance, weight_grams").eq("active", true);
  const evaluation = evaluateRacket(level, v.value, catalog ?? []);

  const row = { ...v.value, image_storage_key: imageKey, specifications: srcUrl ? { source_url: srcUrl } : {}, identification: { source, confidence, confirmed: true }, evaluation, updated_at: new Date().toISOString() };
  const q = typeof b.id === "string"
    ? db.from("racket_profiles").update(row).eq("id", b.id).eq("user_id", userId)
    : db.from("racket_profiles").insert({ ...row, user_id: userId });
  const { data, error } = await q.select("*").maybeSingle();
  if (error || !data) { console.error("racket-save", error?.code); return json({ error: error ? "internal" : "not_found" }, error ? 500 : 404); }
  return json({ racket: data });
});
