// Exclusão da conta pelo próprio usuário (LGPD, art. 18, VI). Ordem segura:
// 1) cancela assinatura ativa no Stripe (se falhar, nada é apagado: a pessoa não pode continuar sendo cobrada sem conta);
// 2) apaga os arquivos do usuário no Storage (vídeos, vídeos de melhores momentos, fotos de raquete);
// 3) apaga o usuário no Auth; as tabelas ligadas a auth.users saem em cascata.
// Registros de pagamento continuam no Stripe pelo prazo legal.
import { admin, BUCKET, getUserId, json, preflight } from "../_shared/common.ts";

const PREFIXES = ["videos", "highlights", "racket-images"];

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const userId = await getUserId(req);
  if (!userId) return json({ error: "unauthorized" }, 401);
  const { confirm } = await req.json().catch(() => ({}));
  if (confirm !== "EXCLUIR") return json({ error: "confirm_required" }, 400);

  const db = admin();

  // 1) Assinaturas ativas no Stripe
  const { data: subs } = await db.from("subscriptions").select("provider_subscription_id, plan_code, plans(kind)")
    .eq("user_id", userId).eq("provider", "stripe").eq("status", "active");
  const recurring = (subs ?? []).filter((s: any) => s.plans?.kind === "subscription" && s.provider_subscription_id?.startsWith("sub_"));
  if (recurring.length) {
    const key = Deno.env.get("STRIPE_SECRET_KEY");
    if (!key) return json({ error: "subscription_cancel_failed" }, 502);
    for (const s of recurring) {
      const r = await fetch(`https://api.stripe.com/v1/subscriptions/${s.provider_subscription_id}`, { method: "DELETE", headers: { authorization: `Bearer ${key}` } });
      if (!r.ok && r.status !== 404) { console.error("account-delete stripe", r.status); return json({ error: "subscription_cancel_failed" }, 502); }
    }
  }

  // 2) Arquivos (todas as pastas do usuário, inclusive arquivos sem registro no banco)
  const bucket = db.storage.from(BUCKET());
  for (const p of PREFIXES) {
    const folder = `${p}/${userId}`;
    for (let round = 0; round < 50; round++) {
      const { data: files, error } = await bucket.list(folder, { limit: 1000 });
      if (error) { console.error("account-delete list", error.message); return json({ error: "internal" }, 502); }
      if (!files?.length) break;
      const { error: re } = await bucket.remove(files.map((f) => `${folder}/${f.name}`));
      if (re) { console.error("account-delete remove", re.message); return json({ error: "internal" }, 502); }
      if (files.length < 1000) break;
    }
  }

  // 3) Conta (cascata nas tabelas do app)
  const { error } = await db.auth.admin.deleteUser(userId);
  if (error) { console.error("account-delete user", error.message); return json({ error: "internal" }, 500); }
  return json({ ok: true });
});
