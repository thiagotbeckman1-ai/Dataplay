import { Link, useSearchParams } from "react-router-dom";
import { lazy, Suspense } from "react";
import { useCredits, useFindingCounts, useIsAdmin, useJobs, usePlan, useProfile } from "../lib/queries";
import InstallCard from "../components/InstallCard";
import { PushToggle } from "./Notifications";
import HeatHistory from "../components/HeatHistory";
import { SkillRadar } from "../components/SkillRadar";
import { skillRows } from "../lib/skills";
import { STATUS_LABEL } from "../lib/status";

export function Dashboard() {
  const counts = useFindingCounts();
  const jobs = useJobs();
  const d = counts.data ?? [];
  const running = (jobs.data ?? []).filter((j) => ["awaiting_upload", "queued", "processing"].includes(j.status)).length;
  const failed = (jobs.data ?? []).filter((j) => j.status === "failed").length;
  const S = d.reduce((a, x) => a + x.strengths, 0), O = d.reduce((a, x) => a + x.improvements, 0);
  return (
    <section className="card" aria-label="Painel" style={{ minWidth: 0, overflow: "hidden" }}>
      <h2>Seu painel</h2>
      <div className="stats">
        <div><b>{d.length}</b><span className="mu">concluídas</span></div>
        <div><b>{running}</b><span className="mu">em andamento</span></div>
        <div><b>{failed}</b><span className="mu">falhas</span></div>
      </div>
      {d.length ? (
        <>
          <b>Suas habilidades nas {d.length} análises</b>
          <SkillRadar rows={skillRows(d.flatMap((x) => x.sList), d.flatMap((x) => x.iList))} />
          <span className="mu" style={{ fontSize: 13 }}>Total nas suas análises: {S} pontos fortes e {O} oportunidades. É uma contagem de observações da IA, não uma nota de desempenho.</span>
        </>
      ) : <span className="mu">Conclua uma análise para ver o painel acumulado.</span>}
      <HeatHistory />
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
          <InstallCard />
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
