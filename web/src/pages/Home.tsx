import { Link, useSearchParams } from "react-router-dom";
import { lazy, Suspense } from "react";
import { useCredits, useFindingCounts, useIsAdmin, useJobs, usePlan, useProfile } from "../lib/queries";
import { PushToggle } from "./Notifications";
import { STATUS_LABEL } from "../lib/status";

export function Dashboard() {
  const counts = useFindingCounts();
  const jobs = useJobs();
  const d = counts.data ?? [];
  const running = (jobs.data ?? []).filter((j) => ["awaiting_upload", "queued", "processing"].includes(j.status)).length;
  const failed = (jobs.data ?? []).filter((j) => j.status === "failed").length;
  const S = d.reduce((a, x) => a + x.strengths, 0), O = d.reduce((a, x) => a + x.improvements, 0);
  const max = Math.max(1, ...d.map((x) => x.strengths + x.improvements));
  return (
    <section className="card" aria-label="Painel">
      <h2>Seu painel</h2>
      <div className="stats">
        <div><b>{d.length}</b><span className="mu">concluídas</span></div>
        <div><b>{running}</b><span className="mu">em andamento</span></div>
        <div><b>{failed}</b><span className="mu">falhas</span></div>
      </div>
      {d.length ? (
        <>
          <span className="mu">Achados por análise (da mais antiga à mais recente)</span>
          <div className="chart" role="img" aria-label={`Pontos fortes: ${S}. Oportunidades: ${O}.`}>
            {d.map((x) => (
              <div key={x.id} className="col" title={x.title}>
                <i style={{ height: `${(x.improvements / max) * 90}px`, background: "var(--ball)", borderRadius: "4px 4px 0 0" }} />
                <i style={{ height: `${(x.strengths / max) * 90}px`, background: "var(--ok)" }} />
              </div>
            ))}
          </div>
          <span><b style={{ color: "var(--ok)" }}>■</b> Pontos fortes: {S} &nbsp; <b style={{ color: "var(--ball)" }}>■</b> Oportunidades: {O}</span>
          <span className="mu" style={{ fontSize: 13 }}>Contagem acumulada dos achados das suas análises concluídas; não é uma nota de desempenho.</span>
        </>
      ) : <span className="mu">Conclua uma análise para ver o painel acumulado.</span>}
    </section>
  );
}

const SearchIn = lazy(() => import("./SearchIn"));
const Costs = lazy(() => import("./Costs"));
const TABS = [["me", "Meu painel"], ["searchin", "DataPlay"], ["costs", "Custos"]] as const;

export default function Home() {
  const profile = useProfile(), credits = useCredits(), plan = usePlan(), jobs = useJobs(3);
  const { data: admin } = useIsAdmin();
  const [sp, setSp] = useSearchParams();
  const tab = admin && (sp.get("tab") === "searchin" || sp.get("tab") === "costs") ? (sp.get("tab") as "searchin" | "costs") : "me";
  return (
    <>
      <div><h1>{profile.data?.display_name ? `Olá, ${profile.data.display_name}` : "Olá"}</h1><span className="mu">Plano {plan.data?.name ?? "…"}</span></div>
      {admin && (
        <div className="seg" role="tablist" aria-label="Painel">
          {TABS.map(([k, label]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setSp(k === "me" ? {} : { tab: k }, { replace: true })}>{label}</button>
          ))}
        </div>
      )}
      {tab === "searchin" && <Suspense fallback={<p className="mu">Carregando…</p>}><SearchIn /></Suspense>}
      {tab === "costs" && <Suspense fallback={<p className="mu">Carregando…</p>}><Costs /></Suspense>}
      {tab === "me" && (
        <>
          {(profile.isError || credits.isError) && <div className="card er">Não conseguimos carregar seus dados. Recarregue a página.</div>}
          <section className="card accent">
            <span className="mu">Créditos disponíveis</span>
            <span className="big">{credits.data?.available_credits ?? "–"}</span>
            {!!credits.data?.reserved_credits && <span className="mu">{credits.data.reserved_credits} reservado(s) em análises em andamento</span>}
          </section>
          <PushToggle />
          <Dashboard />
          <h2>Últimas análises</h2>
          {jobs.data?.length === 0 && <div className="card">Você ainda não enviou nenhum vídeo. Grave um treino ou uma partida e toque em Analisar.</div>}
          {jobs.data?.map((j) => (
            <Link key={j.id} to={`/analysis/${j.id}`} className="card"><b>{j.title}</b><span className="mu">{STATUS_LABEL[j.status] ?? j.status} · {new Date(j.created_at).toLocaleDateString("pt-BR")}</span></Link>
          ))}
        </>
      )}
    </>
  );
}
