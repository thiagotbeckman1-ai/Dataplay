import type { SupabaseClient } from "@supabase/supabase-js";
import webpush from "web-push";
import { log } from "./log";

export type PushConfig = { publicKey: string; privateKey: string; subject: string } | null;

export function pushConfigFromEnv(env = process.env): PushConfig {
  const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey, VAPID_SUBJECT: subject } = env;
  return publicKey && privateKey && subject ? { publicKey, privateKey, subject } : null;
}

const MAX_PUSH_ATTEMPTS = 3;

/** Envia web push das notificações pendentes. Sem VAPID configurado, não faz nada (a notificação continua no app). */
export async function flushNotifications(db: SupabaseClient, push: PushConfig) {
  if (!push) return;
  webpush.setVapidDetails(push.subject, push.publicKey, push.privateKey);

  const { data: pending, error } = await db.from("notifications")
    .select("id, user_id, title, body, url, push_attempts")
    .is("push_sent_at", null).lt("push_attempts", MAX_PUSH_ATTEMPTS)
    .gt("created_at", new Date(Date.now() - 24 * 3600_000).toISOString())
    .order("created_at").limit(50);
  if (error) { log("notify_query_failed", { code: error.code }); return; }

  for (const n of pending ?? []) {
    const { data: subs } = await db.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("user_id", n.user_id);
    let delivered = 0;
    for (const s of subs ?? []) {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify({ title: n.title, body: n.body, url: n.url, tag: n.id }),
          { TTL: 3600, urgency: "normal" },
        );
        delivered++;
        await db.from("push_subscriptions").update({ last_success_at: new Date().toISOString(), failure_count: 0 }).eq("id", s.id);
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) await db.from("push_subscriptions").delete().eq("id", s.id); // assinatura expirada
        else log("push_failed", { status: status ?? null });
      }
    }
    // Sem assinatura ou entregue: encerra. Falha transitória: conta tentativa e tenta de novo.
    const done = delivered > 0 || (subs ?? []).length === 0;
    await db.from("notifications").update(done ? { push_sent_at: new Date().toISOString() } : { push_attempts: n.push_attempts + 1 }).eq("id", n.id);
  }
}
