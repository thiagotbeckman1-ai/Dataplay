// Webhook do Stripe: assinatura verificada, eventos deduplicados e créditos idempotentes.
// Publicar com: supabase functions deploy stripe-webhook --no-verify-jwt
import Stripe from "npm:stripe@17";
import { admin, env, json } from "../_shared/common.ts";
import { dayUseWindow, grantKey, parseMetadata, refundFraction, subscriptionRow } from "../_shared/billing.ts";

const stripe = new Stripe(env("STRIPE_SECRET_KEY"), { httpClient: Stripe.createFetchHttpClient() });
const cryptoProvider = Stripe.createSubtleCryptoProvider();
const CONFLICT = "provider,provider_subscription_id";
type Db = ReturnType<typeof admin>;

async function plan(db: Db, code: string) {
  const { data } = await db.from("plans").select("code, name, kind, monthly_credits, duration_hours").eq("code", code).maybeSingle();
  if (!data) throw new Error("plan_not_found");
  return data;
}

/** Concede créditos (idempotente pela chave). Erro aqui lança: o evento não é marcado como processado e o Stripe reenvia. */
async function grant(db: Db, userId: string, amount: number, key: string, desc: string, expires?: string) {
  const { error } = await db.rpc("grant_credits", { p_user: userId, p_amount: amount, p_key: key, p_desc: desc, ...(expires ? { p_expires: expires } : {}) });
  if (error) throw new Error(`grant_credits: ${error.code ?? error.message}`);
}

async function syncSubscription(db: Db, sub: Stripe.Subscription) {
  const m = parseMetadata(sub.metadata);
  if (!m) return null; // não foi criada por nós
  const { error } = await db.from("subscriptions").upsert(subscriptionRow(sub, m), { onConflict: CONFLICT });
  if (error) throw error;
  return m;
}

async function activateDayUse(db: Db, s: Stripe.Checkout.Session, m: { userId: string; planCode: string }) {
  const p = await plan(db, m.planCode);
  if (p.kind !== "day_use" || !p.duration_hours || !s.payment_intent) return;
  const w = dayUseWindow(new Date(), p.duration_hours);
  // ignoreDuplicates: reentrega do mesmo evento não estende o prazo de 24 h.
  const { error } = await db.from("subscriptions").upsert({
    user_id: m.userId, plan_code: p.code, provider: "stripe", provider_customer_id: typeof s.customer === "string" ? s.customer : null,
    provider_subscription_id: String(s.payment_intent), status: "active", starts_at: w.starts, expires_at: w.expires,
  }, { onConflict: CONFLICT, ignoreDuplicates: true });
  if (error) throw error;
  // Créditos do Day Use valem só durante as 24 h do acesso (expiram junto; a expiração roda de hora em hora no worker).
  await grant(db, m.userId, p.monthly_credits, grantKey("dayuse", s.id), "Créditos do Day Use (24 h)", w.expires);
}

async function grantPack(db: Db, s: Stripe.Checkout.Session, m: { userId: string; planCode: string }) {
  const { data: p } = await db.from("plans").select("code, name, kind, monthly_credits, validity_days").eq("code", m.planCode).maybeSingle();
  if (!p || p.kind !== "credit_pack") return;
  const expires = new Date(Date.now() + (p.validity_days ?? 365) * 86400_000).toISOString();
  await grant(db, m.userId, p.monthly_credits, grantKey("pack", s.id), `Créditos do ${p.name}`, expires);
}

async function handle(event: Stripe.Event, db: Db) {
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const s = event.data.object as Stripe.Checkout.Session;
      const m = parseMetadata(s.metadata);
      if (!m) return;
      if (s.mode === "subscription" && s.subscription) await syncSubscription(db, await stripe.subscriptions.retrieve(String(s.subscription)));
      else if (s.mode === "payment" && s.payment_status === "paid") {
        const { data: p } = await db.from("plans").select("kind").eq("code", m.planCode).maybeSingle();
        if (p?.kind === "credit_pack") await grantPack(db, s, m); else await activateDayUse(db, s, m);
      }
      return;
    }
    case "invoice.paid": {
      const inv = event.data.object as any;
      const subId = inv.subscription ?? inv.parent?.subscription_details?.subscription;
      if (!subId) return;
      const m = await syncSubscription(db, await stripe.subscriptions.retrieve(String(subId)));
      if (!m) return;
      const p = await plan(db, m.planCode);
      await grant(db, m.userId, p.monthly_credits, grantKey("invoice", inv.id), `Créditos do plano ${p.name}`);
      return;
    }
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      await syncSubscription(db, event.data.object as Stripe.Subscription);
      return;
    case "charge.refunded": {
      const ch = event.data.object as Stripe.Charge;
      const pi = typeof ch.payment_intent === "string" ? ch.payment_intent : ch.payment_intent?.id;
      if (!pi) return;
      const fraction = refundFraction(ch.amount, ch.amount_refunded);
      // Reembolso total do Day Use encerra o acesso.
      if (fraction >= 1) {
        const { error } = await db.from("subscriptions").update({ status: "refunded", expires_at: new Date().toISOString(), updated_at: new Date().toISOString() })
          .eq("provider", "stripe").eq("provider_subscription_id", pi);
        if (error) throw error;
      }
      // Retira os créditos daquela compra (pacote ou Day Use), proporcional ao reembolso e só o que ainda não foi usado.
      // As concessões são marcadas pela sessão do Checkout; lançamentos manuais usam o próprio payment_intent.
      const sessions = await stripe.checkout.sessions.list({ payment_intent: pi, limit: 1 });
      const cs = sessions.data[0]?.id;
      const keys = [grantKey("dayuse", pi), ...(cs ? [grantKey("pack", cs), grantKey("dayuse", cs)] : [])];
      for (const key of keys) {
        const { error } = await db.rpc("revoke_credit_grant", { p_key: key, p_fraction: fraction, p_ref: `${ch.id}:${ch.amount_refunded}` });
        if (error) throw new Error(`revoke_credit_grant: ${error.code ?? error.message}`);
      }
      return;
    }
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const sig = req.headers.get("stripe-signature");
  // Aceita mais de uma chave separada por vírgula (ex.: teste e produção) e ignora espaços colados junto.
  const secrets = env("STRIPE_WEBHOOK_SECRET").split(",").map((x) => x.trim()).filter(Boolean);
  if (!sig || !secrets.length) { console.error("stripe-webhook sem assinatura ou sem STRIPE_WEBHOOK_SECRET"); return json({ error: "invalid_signature" }, 400); }
  const raw = await req.text();
  let event: Stripe.Event | null = null;
  for (const secret of secrets) {
    try { event = await stripe.webhooks.constructEventAsync(raw, sig, secret, undefined, cryptoProvider); break; } catch { /* tenta a próxima chave */ }
  }
  if (!event) {
    // Diagnóstico sem expor a chave: só formato e tamanho.
    console.error("stripe-webhook assinatura inválida", secrets.map((x) => `${x.slice(0, 6)}… (${x.length})`).join(", "));
    return json({ error: "invalid_signature" }, 400);
  }

  const db = admin();
  const { data: fresh } = await db.rpc("claim_stripe_event", { p_id: event.id, p_type: event.type });
  if (!fresh) return json({ received: true, duplicate: true });
  try {
    await handle(event, db);
    await db.rpc("finish_stripe_event", { p_id: event.id });
    return json({ received: true });
  } catch (e) {
    console.error("stripe-webhook", event.type, e instanceof Error ? e.message : "erro");
    return json({ error: "processing_failed" }, 500); // o Stripe reenvia
  }
});
