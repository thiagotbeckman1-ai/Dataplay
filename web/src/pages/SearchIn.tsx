import { useState } from "react";
import { useAdminDaily, useAdminFunnel, useAdminOverview, useAdminPlans, useAdminUsers } from "../lib/queries";

const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : "–");
const fmt = (n: number | undefined) => (n === undefined ? "–" : n.toLocaleString("pt-BR"));

export default function SearchIn() {
  const [days, setDays] = useState(30);
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const ov = useAdminOverview(true), fn = useAdminFunnel(days, true), daily = useAdminDaily(days, true), plans = useAdminPlans(true), users = useAdminUsers(term, true);
  const o = ov.data, f = fn.data;
  if (ov.isError) return <div className="card er" role="alert">Sem permissão ou falha ao carregar. Seu usuário precisa estar na tabela admins.</div>;

  const kpis: [string, string, string][] = [
    [fmt(o?.users_total), "Usuários", `+${fmt(o?.users_new_7d)} em 7 dias`],
    [fmt(o?.active_7d), "Ativos 7 dias", o ? `${pct(o.active_7d, o.users_total)} da base` : ""],
    [fmt(o?.active_30d), "Ativos 30 dias", o ? `${pct(o.active_30d, o.users_total)} da base` : ""],
    [fmt(o?.paying), "Assinantes", o ? `${pct(o.paying, o.users_total)} da base` : ""],
    [fmt(o?.jobs_completed), "Análises concluídas", o ? `${pct(o.jobs_failed, o.jobs_total)} de falhas` : ""],
    [fmt(o?.credits_consumed_30d), "Créditos usados 30d", `${fmt(o?.coach_messages_30d)} msgs ao treinador`],
  ];
  const steps: [string, number][] = f ? [["Cadastraram", f.signed_up], ["Enviaram vídeo", f.created_job], ["Receberam análise", f.completed_job], ["Voltaram (2+)", f.returned]] : [];
  const d = daily.data ?? [];
  const max = Math.max(1, ...d.map((x) => Math.max(x.signups, x.jobs)));

  return (
    <>
      <p className="mu" style={{ margin: 0, fontSize: 13 }}>Métricas agregadas da sua base. E-mails aparecem mascarados e só há dados reais; nada é estimado.</p>
      <div className="kpis">{kpis.map(([v, l, s]) => <div className="kpi" key={l}><b>{v}</b><span>{l}</span><span>{s}</span></div>)}</div>

      <div className="row"><h2>Período</h2>
        <select aria-label="Período" value={days} onChange={(e) => setDays(Number(e.target.value))} style={{ minHeight: 40 }}>
          <option value={7}>7 dias</option><option value={30}>30 dias</option><option value={90}>90 dias</option>
        </select>
      </div>

      <section className="card" aria-label="Funil de ativação">
        <h2>Funil de ativação</h2>
        <span className="mu" style={{ fontSize: 13 }}>Quem se cadastrou nos últimos {days} dias e até onde chegou.</span>
        <div className="funnel">
          {steps.map(([l, v]) => (
            <div key={l}><div className="row"><span>{l}</span><b>{fmt(v)} <span className="mu">({pct(v, steps[0][1])})</span></b></div>
              <div className="bar"><i style={{ width: pct(v, steps[0][1]) === "–" ? "0%" : `${(v / steps[0][1]) * 100}%` }} /></div></div>
          ))}
        </div>
      </section>

      <section className="card" aria-label="Cadastros e análises por dia">
        <h2>Cadastros e análises por dia</h2>
        <div className="chart" role="img" aria-label={`Cadastros: ${d.reduce((a, x) => a + Number(x.signups), 0)}. Análises enviadas: ${d.reduce((a, x) => a + Number(x.jobs), 0)}.`}>
          {d.map((x) => (
            <div key={x.day} className="col" title={`${new Date(x.day + "T12:00").toLocaleDateString("pt-BR")}: ${x.signups} cadastros, ${x.jobs} análises`}>
              <i style={{ height: `${(Number(x.jobs) / max) * 48}px`, background: "var(--brand2)" }} />
              <i style={{ height: `${(Number(x.signups) / max) * 48}px`, background: "var(--brand)" }} />
            </div>
          ))}
        </div>
        <span><b style={{ color: "var(--brand)" }}>■</b> Cadastros &nbsp; <b style={{ color: "var(--brand2)" }}>■</b> Análises enviadas</span>
      </section>

      <section className="card" aria-label="Planos">
        <h2>Usuários por plano</h2>
        {plans.data?.map((p) => <div className="row" key={p.plan}><span>{p.plan}</span><b>{fmt(Number(p.users))}</b></div>)}
      </section>

      <section className="card" aria-label="Usuários">
        <h2>Usuários</h2>
        <form className="send" onSubmit={(e) => { e.preventDefault(); setTerm(q.trim()); }}>
          <input type="search" placeholder="Buscar por nome ou e-mail" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar usuário" />
          <button className="btn" type="submit">Buscar</button>
        </form>
        {users.isLoading && <span className="mu">Carregando…</span>}
        {users.data?.length === 0 && <span className="mu">Nenhum usuário encontrado.</span>}
        <div className="scroll-x">
          <table className="tbl">
            <thead><tr><th>Usuário</th><th>Plano</th><th>Análises</th><th>Créditos</th><th>Entrou</th><th>Última</th></tr></thead>
            <tbody>
              {users.data?.map((u) => (
                <tr key={u.user_id}>
                  <td>{u.display_name ?? "—"}<br /><span className="mu">{u.email_masked ?? ""}</span></td>
                  <td><span className="chip">{u.plan}</span></td>
                  <td>{u.completed}/{u.jobs}</td><td>{u.credits_consumed}</td>
                  <td>{new Date(u.joined_at).toLocaleDateString("pt-BR")}</td>
                  <td>{u.last_activity ? new Date(u.last_activity).toLocaleDateString("pt-BR") : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <span className="mu" style={{ fontSize: 12 }}>Mostra os 50 mais recentes. Análises: concluídas/enviadas.</span>
      </section>
    </>
  );
}
