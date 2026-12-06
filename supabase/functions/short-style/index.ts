// Estilo e voz dos vídeos para redes sociais. Vale uma vez por compra: depois de escolher, só dá para trocar quando houver uma nova compra (assinatura, renovação ou pacote).
import { admin, getUserId, json, preflight } from "../_shared/common.ts";

const STYLES = ["narrador", "cinematico", "coach"], VOICES = ["atlas", "orion", "helios", "dinamico", "sem_voz"];

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const userId = await getUserId(req);
  if (!userId) return json({ error: "unauthorized" }, 401);
  const b = await req.json().catch(() => ({}));
  const db = admin();

  const { data: ref } = await db.rpc("short_current_ref", { p_user: userId });
  const { data: cur } = await db.from("short_style_choices").select("style, voice, grant_ref").eq("user_id", userId).maybeSingle();
  // Administradores (tabela admins) trocam sempre, para testar estilos e vozes; para os demais vale a regra de uma escolha por compra.
  const { data: adm } = await db.from("admins").select("user_id").eq("user_id", userId).maybeSingle();
  const locked = !adm && !!cur && cur.grant_ref === ref;
  const state = { style: cur?.style ?? "narrador", voice: cur?.voice ?? "atlas", chosen: !!cur, locked };

  if (b.action !== "set") return json(state);
  if (!STYLES.includes(b.style) || !VOICES.includes(b.voice)) return json({ error: "invalid_body" }, 400);
  if (locked) return json({ error: "style_locked", ...state }, 409);
  const { error } = await db.from("short_style_choices").upsert({ user_id: userId, style: b.style, voice: b.voice, grant_ref: ref ?? "free", chosen_at: new Date().toISOString() });
  if (error) { console.error("short-style", error.code); return json({ error: "internal" }, 500); }
  return json({ style: b.style, voice: b.voice, chosen: true, locked: !adm });
});
