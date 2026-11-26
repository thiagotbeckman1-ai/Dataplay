// Cria uma sessão do Stripe Checkout. O preço vem do banco (nunca do cliente) e o usuário vai para a página do Stripe.
import Stripe from "npm:stripe@17";
import { admin, getUserId, json, preflight } from "../_shared/common.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const userId = await getUserId(req);
  if (!userId) return json({ error: "unauthorized" }, 401);
  const { planCode } = await req.json().catch(() => ({}));
  const site = Deno.env.get("SITE_URL");
  if (!Deno.env.get("STRIPE_SECRET_KEY") || !site) return json({ error: "internal" }, 500);

  const db = admin();
  const { data: plan } = await db.from("plans").select("code, kind, stripe_price_id").eq("code", String(planCode)).eq("active", true).maybeSingle();
  if (!plan || plan.kind === "free" || !plan.stripe_price_id) return json({ error: "plan_unavailable" }, 400);

  const nowIso = new Date().toISOString();
  const { data: active } = await db.from("subscriptions").select("plan_code").eq("user_id", userId).eq("status", "active")
    .or(`expires_at.is.null,expires_at.gt.${nowIso}`);
  if (plan.kind !== "credit_pack" && active?.some((s) => s.plan_code === plan.code)) return json({ error: plan.kind === "subscription" ? "already_subscribed" : "already_active" }, 409);

  const { data: prev } = await db.from("subscriptions").select("provider_customer_id").eq("user_id", userId).eq("provider", "stripe")
    .not("provider_customer_id", "is", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const { data: u } = await db.auth.admin.getUserById(userId);

  const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!, { httpClient: Stripe.createFetchHttpClient() });
  const metadata = { user_id: userId, plan_code: plan.code };
  try {
    const session = await stripe.checkout.sessions.create({
      mode: plan.kind === "subscription" ? "subscription" : "payment",
      line_items: [{ price: plan.stripe_price_id, quantity: 1 }],
      client_reference_id: userId, metadata,
      ...(prev?.provider_customer_id ? { customer: prev.provider_customer_id } : { customer_email: u.user?.email ?? undefined }),
      ...(plan.kind === "subscription" ? { subscription_data: { metadata } } : { payment_intent_data: { metadata } }),
      success_url: `${site}/plans?status=success`, cancel_url: `${site}/plans?status=cancelled`,
    });
    return json({ url: session.url });
  } catch (e) {
    console.error("billing-checkout", e instanceof Error ? e.message : "erro");
    return json({ error: "internal" }, 502);
  }
});
