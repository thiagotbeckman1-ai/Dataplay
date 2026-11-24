// Portal do cliente do Stripe: o usuário gerencia pagamento e cancela a assinatura.
import Stripe from "npm:stripe@17";
import { admin, getUserId, json, preflight } from "../_shared/common.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const userId = await getUserId(req);
  if (!userId) return json({ error: "unauthorized" }, 401);
  const site = Deno.env.get("SITE_URL");
  if (!Deno.env.get("STRIPE_SECRET_KEY") || !site) return json({ error: "internal" }, 500);

  const { data: row } = await admin().from("subscriptions").select("provider_customer_id").eq("user_id", userId).eq("provider", "stripe")
    .not("provider_customer_id", "is", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!row?.provider_customer_id) return json({ error: "no_customer" }, 404);

  const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!, { httpClient: Stripe.createFetchHttpClient() });
  try {
    const s = await stripe.billingPortal.sessions.create({ customer: row.provider_customer_id, return_url: `${site}/plans` });
    return json({ url: s.url });
  } catch (e) {
    console.error("billing-portal", e instanceof Error ? e.message : "erro");
    return json({ error: "internal" }, 502);
  }
});
