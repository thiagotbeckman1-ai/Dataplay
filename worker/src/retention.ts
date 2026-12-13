import type { SupabaseClient } from "@supabase/supabase-js";
import type { Storage } from "./storage";
import { log } from "./log";

/** Apaga do Storage os vídeos com retenção vencida e só então marca como removidos (idempotente). */
export async function purgeExpiredVideos(db: SupabaseClient, store: Storage, batch = 50) {
  const { data } = await db.from("videos").select("id, storage_key").is("deleted_at", null)
    .lt("retention_expires_at", new Date().toISOString()).limit(batch);
  let purged = 0;
  for (const v of data ?? []) {
    try {
      await store.remove(v.storage_key); // DeleteObject não falha se o objeto já não existe
      await db.from("videos").update({ upload_status: "deleted", deleted_at: new Date().toISOString() }).eq("id", v.id);
      purged++;
    } catch { log("purge_failed", { videoId: v.id }); }
  }
  if (purged) log("videos_purged", { count: purged });
}

/** O recurso "vídeo para redes" foi retirado: apaga os arquivos que sobraram em highlights/<usuário>/. Sem arquivos, não faz nada. */
export async function purgeOldHighlightFiles(store: Storage) {
  try {
    const n = await store.removeFolder("highlights");
    if (n) log("old_highlights_removed", { count: n });
  } catch (e) { log("old_highlights_remove_failed", { message: e instanceof Error ? e.message : "erro" }); }
}

/** Expira créditos de pacotes vencidos (12 meses). */
export async function expireCreditPacks(db: SupabaseClient) {
  const { data, error } = await db.rpc("expire_credit_packs");
  if (error) log("expire_credits_failed", { code: error.code }); else if (data) log("credits_expired", { count: data });
}

/** Lembretes de treino (a função do banco só age às 18h de Brasília e se o ritmo da semana estiver atrasado). */
export async function sendTrainingReminders(db: SupabaseClient) {
  const { data, error } = await db.rpc("plan_reminders");
  if (error) log("plan_reminders_failed", { code: error.code }); else if (data) log("plan_reminders", { count: data });
}
