// Regras puras de cobrança (sem dependências, testáveis fora do Deno).
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Metadados que NÓS colocamos na sessão de checkout; sem eles o evento não é nosso e é ignorado. */
export function parseMetadata(m: any): { userId: string; planCode: string } | null {
  const u = m?.user_id, p = m?.plan_code;
  return typeof u === "string" && UUID_RE.test(u) && typeof p === "string" && /^[a-z0-9_]{2,30}$/.test(p) ? { userId: u, planCode: p } : null;
}

export const mapStripeStatus = (s: string) => (s === "active" || s === "trialing" ? "active" : s);
export const grantKey = (kind: string, id: string) => `stripe:${kind}:${id}`;

const iso = (t: unknown) => (typeof t === "number" ? new Date(t * 1000).toISOString() : null);
/** O fim do período está em lugares diferentes conforme a versão da API do Stripe. */
export const periodEndIso = (sub: any) => iso(sub?.items?.data?.[0]?.current_period_end ?? sub?.current_period_end);
export const periodStartIso = (sub: any) => iso(sub?.items?.data?.[0]?.current_period_start ?? sub?.current_period_start);

export function dayUseWindow(now: Date, hours: number) {
  return { starts: now.toISOString(), expires: new Date(now.getTime() + hours * 3600_000).toISOString() };
}

/** Linha de `subscriptions` a partir de uma assinatura do Stripe. Cancelada/encerrada deixa de dar acesso. */
export function subscriptionRow(sub: any, m: { userId: string; planCode: string }, now = new Date()) {
  const status = mapStripeStatus(String(sub?.status));
  const ended = status === "canceled" || status === "incomplete_expired";
  return {
    user_id: m.userId, plan_code: m.planCode, provider: "stripe",
    provider_customer_id: typeof sub?.customer === "string" ? sub.customer : sub?.customer?.id ?? null,
    provider_subscription_id: String(sub?.id), status,
    starts_at: periodStartIso(sub), expires_at: ended ? now.toISOString() : periodEndIso(sub),
    updated_at: now.toISOString(),
  };
}

/** Fração ACUMULADA reembolsada de uma cobrança (0..1). Usada para retirar os créditos proporcionais da compra. */
export function refundFraction(amount: unknown, refunded: unknown): number {
  const a = Number(amount), r = Number(refunded);
  if (!Number.isFinite(a) || !Number.isFinite(r) || a <= 0 || r <= 0) return 0;
  return Math.min(1, r / a);
}
