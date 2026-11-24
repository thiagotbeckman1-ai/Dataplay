import type { SupabaseClient } from "@supabase/supabase-js";
import type { R2 } from "./storage";
import { log } from "./log";

/** Apaga do R2 os vídeos com retenção vencida e só então marca como removidos (idempotente). */
export async function purgeExpiredVideos(db: SupabaseClient, r2: R2, batch = 50) {
  const { data } = await db.from("videos").select("id, storage_key").is("deleted_at", null)
    .lt("retention_expires_at", new Date().toISOString()).limit(batch);
  let purged = 0;
  for (const v of data ?? []) {
    try {
      await r2.remove(v.storage_key); // DeleteObject não falha se o objeto já não existe
      await db.from("videos").update({ upload_status: "deleted", deleted_at: new Date().toISOString() }).eq("id", v.id);
      purged++;
    } catch { log("purge_failed", { videoId: v.id }); }
  }
  if (purged) log("videos_purged", { count: purged });
}
