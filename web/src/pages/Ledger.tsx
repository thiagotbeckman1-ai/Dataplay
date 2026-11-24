import { useCredits, useLedger } from "../lib/queries";

const TYPE: Record<string, string> = { grant: "Crédito", reserve: "Reserva", consume: "Consumo", refund: "Devolução" };

export default function Ledger() {
  const credits = useCredits(), ledger = useLedger();
  return (
    <>
      <h1>Movimentações de crédito</h1>
      <section className="card">
        <span className="mu">Saldo disponível</span><span className="big">{credits.data?.available_credits ?? "–"}</span>
        <span className="mu" style={{ fontSize: 13 }}>A reserva vira consumo quando a análise conclui; falha técnica devolve o crédito.</span>
      </section>
      {ledger.isError && <div className="card er">Não foi possível carregar as movimentações.</div>}
      {ledger.data?.map((x) => (
        <div key={x.id} className="card">
          <div className="row"><b>{x.description ?? TYPE[x.transaction_type]}</b><b style={{ color: x.amount > 0 ? "var(--ok)" : "var(--ball)" }}>{x.amount > 0 ? "+" : ""}{x.amount}</b></div>
          <span className="mu" style={{ fontSize: 13 }}>{TYPE[x.transaction_type]} · {new Date(x.created_at).toLocaleString("pt-BR")}</span>
        </div>
      ))}
    </>
  );
}
