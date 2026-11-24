import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { callFunction, ERROR_TEXT } from "../lib/api";
import { useCredits, usePlan, usePlans, useSubscription } from "../lib/queries";

export default function Plans() {
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const status = params.get("status");
  const plans = usePlans(), sub = useSubscription(), plan = usePlan(), credits = useCredits();
  const [busy, setBusy] = useState<string | null>(null), [error, setError] = useState("");

  // Ao voltar do pagamento, só mostramos o que o SERVIDOR confirmou: consultamos por ~30 s.
  useEffect(() => {
    if (status !== "success") return;
    let n = 0;
    const t = setInterval(() => { qc.invalidateQueries({ queryKey: ["subscription"] }); qc.invalidateQueries({ queryKey: ["plan"] }); qc.invalidateQueries({ queryKey: ["credits"] }); if (++n >= 10) clearInterval(t); }, 3000);
    return () => clearInterval(t);
  }, [status, qc]);

  const go = async (fn: "billing-checkout" | "billing-portal", body: unknown, key: string) => {
    setBusy(key); setError("");
    try { const r = await callFunction<{ url: string }>(fn, body); window.location.assign(r.url); }
    catch (e) { setError(ERROR_TEXT[(e as { code?: string }).code ?? "internal"] ?? ERROR_TEXT.internal); setBusy(null); }
  };

  const current = plan.data?.code ?? "free";
  const paid = !!sub.data;
  const describe = (p: NonNullable<typeof plans.data>[number]) =>
    p.kind === "free" ? `${p.monthly_credits} créditos de boas-vindas`
    : p.kind === "day_use" ? `${p.monthly_credits} créditos válidos por ${p.duration_hours ?? 24} h · não é assinatura`
    : `${p.monthly_credits} créditos por mês`;

  return (
    <>
      <h1>Planos e créditos</h1>
      {status === "success" && <div className="card">{paid ? <span className="ok">Pagamento confirmado pelo servidor. Plano atualizado.</span> : <span className="mu">Pagamento enviado. Aguardando a confirmação do Stripe… isso pode levar alguns segundos.</span>}</div>}
      {status === "cancelled" && <div className="card mu">Pagamento cancelado. Nada foi cobrado.</div>}
      <section className="card">
        <span className="mu">Plano atual</span>
        <h2>{plan.data?.name ?? "…"}</h2>
        {sub.data?.expires_at && <span className="mu">{sub.data.plan_code === "day_use" ? "Expira em" : "Renova ou expira em"} {new Date(sub.data.expires_at).toLocaleString("pt-BR")}</span>}
        <span>Créditos disponíveis: <b>{credits.data?.available_credits ?? "–"}</b></span>
        {paid && sub.data?.plan_code !== "day_use" && <button className="btn ghost" disabled={busy !== null} onClick={() => go("billing-portal", {}, "portal")}>Gerenciar assinatura e pagamento</button>}
      </section>
      {error && <span className="er" role="alert">{error}</span>}
      {plans.data?.map((p) => (
        <section key={p.code} className="card">
          <h2>{p.name}{current === p.code ? " · atual" : ""}</h2>
          <ul>
            <li>{describe(p)}</li>
            <li>Vídeos até {p.max_video_mb} MB e {Math.round(p.max_video_seconds / 60)} min</li>
            <li>{p.coach_daily_messages} mensagens por dia com o treinador</li>
          </ul>
          {p.kind !== "free" && (
            <button className="btn" disabled={busy !== null || current === p.code} onClick={() => go("billing-checkout", { planCode: p.code }, p.code)}>
              {busy === p.code ? "Abrindo pagamento…" : current === p.code ? "Plano ativo" : p.kind === "subscription" ? "Assinar" : "Comprar acesso de 24 h"}
            </button>
          )}
        </section>
      ))}
      <p className="mu" style={{ fontSize: 13 }}>O valor é mostrado na página de pagamento do Stripe. Limites e benefícios são configurados no backend. Seu acesso só muda depois que o servidor confirma o pagamento.</p>
    </>
  );
}
