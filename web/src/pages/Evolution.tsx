import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "../lib/supabase";
import { useAnalysisHistory, useGoals } from "../lib/queries";
import { GOAL_LABEL, goalProgress, share, skillEvolution, type Goal, type Trend } from "../lib/evolution";
import { RADAR_SKILLS, SKILL_LABEL, skillRows } from "../lib/skills";
import { zoneShares } from "../lib/zones";
import SuggestedGoal from "../components/SuggestedGoal";

const TREND: Record<Trend, [string, string]> = { melhorou: ["Melhorou", "var(--ok, #4ade80)"], piorou: ["Atenção", "var(--danger)"], estavel: ["Estável", "var(--muted)"], poucos_dados: ["Poucos dados", "var(--muted)"] };
const fmt = (d: string) => new Date(d).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

function Spark({ values }: { values: (number | null)[] }) {
  const w = 120, h = 32, n = values.length;
  const pts = values.map((v, i) => (v == null ? null : [n === 1 ? w / 2 : (i / (n - 1)) * w, h - 3 - (v / 100) * (h - 6)] as const));
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Evolução: ${values.map((v) => (v == null ? "–" : v + "%")).join(", ")}`}>
      <polyline points={pts.filter(Boolean).map((p) => p!.join(",")).join(" ")} fill="none" stroke="#4ade80" strokeWidth={2} />
      {pts.map((p, i) => p && <circle key={i} cx={p[0]} cy={p[1]} r={3} fill="#4ade80" />)}
    </svg>
  );
}

function Goals({ hist }: { hist: NonNullable<ReturnType<typeof useAnalysisHistory>["data"]> }) {
  const qc = useQueryClient(), goals = useGoals();
  const [kind, setKind] = useState<Goal["kind"]>("skill_share"), [skill, setSkill] = useState("defesa"), [target, setTarget] = useState(60), [err, setErr] = useState("");

  const currentOf = (g: Goal): number | null => {
    const after = hist.filter((a) => a.date > g.created_at);
    const last = after[after.length - 1];
    if (!last) return null;
    if (g.kind === "skill_share") { const r = skillRows(last.strengths, last.improvements).find((x) => x.skill === g.skill); return r ? share(r.strengths, r.improvements) : null; }
    const z = zoneShares(last.heat); return z ? (g.kind === "zone_rede" ? z.depth.rede : z.depth.fundo) : null;
  };
  const baselineOf = (k: Goal["kind"], s: string): number | null => {
    const last = hist[hist.length - 1];
    if (!last) return null;
    if (k === "skill_share") { const r = skillRows(last.strengths, last.improvements).find((x) => x.skill === s); return r ? share(r.strengths, r.improvements) : null; }
    const z = zoneShares(last.heat); return z ? (k === "zone_rede" ? z.depth.rede : z.depth.fundo) : null;
  };

  useEffect(() => { // marca como cumprida quando a medição mais recente bate a meta
    for (const g of goals.data ?? []) if (!g.achieved_at && goalProgress(g, currentOf(g)).achieved)
      supabase.from("athlete_goals").update({ achieved_at: new Date().toISOString() }).eq("id", g.id).then(() => qc.invalidateQueries({ queryKey: ["goals"] }));
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const add = async () => {
    setErr("");
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("athlete_goals").insert({ user_id: u.user!.id, kind, skill: kind === "skill_share" ? skill : null, target, baseline: baselineOf(kind, skill) });
    if (error) setErr(error.message.includes("goal_limit") ? "Você já tem 3 metas em aberto. Conclua ou apague uma." : "Não foi possível criar a meta.");
    else qc.invalidateQueries({ queryKey: ["goals"] });
  };
  const del = async (id: string) => { await supabase.from("athlete_goals").delete().eq("id", id); qc.invalidateQueries({ queryKey: ["goals"] }); };

  return (
    <section className="card">
      <h2>Suas metas</h2>
      {goals.data?.length === 0 && <span className="mu">Defina uma meta e confira depois de cada nova análise.</span>}
      {goals.data?.map((g) => {
        const pr = goalProgress(g, currentOf(g));
        return (
          <div key={g.id} style={{ display: "grid", gap: 4 }}>
            <b>{GOAL_LABEL(g)}</b>
            <div className="bar" role="progressbar" aria-valuenow={pr.pct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${g.achieved_at ? 100 : pr.pct}%` }} /></div>
            <span className="mu" style={{ fontSize: 13 }}>
              {g.achieved_at ? "Meta cumprida 🎉" : pr.current == null ? "Aguardando uma nova análise com esse dado." : `Última medição: ${pr.current}% · ${pr.pct}% do caminho`}
              {" · "}<button type="button" className="link" onClick={() => del(g.id)}>apagar</button>
            </span>
          </div>
        );
      })}
      <div className="grid2">
        <label>Tipo<select value={kind} onChange={(e) => { const k = e.target.value as Goal["kind"]; setKind(k); setTarget(k === "zone_fundo" ? 30 : k === "zone_rede" ? 50 : 60); }}>
          <option value="skill_share">Habilidade (% de pontos fortes)</option><option value="zone_rede">Tempo na rede (mín. %)</option><option value="zone_fundo">Tempo no fundo (máx. %)</option></select></label>
        {kind === "skill_share" && <label>Habilidade<select value={skill} onChange={(e) => setSkill(e.target.value)}>{RADAR_SKILLS.map((s) => <option key={s} value={s}>{SKILL_LABEL[s]}</option>)}</select></label>}
        <label>Meta (%)<input type="number" min={1} max={100} value={target} onChange={(e) => setTarget(Math.max(1, Math.min(100, Number(e.target.value) || 1)))} /></label>
      </div>
      {err && <span className="er" role="alert">{err}</span>}
      <button type="button" className="btn" onClick={add}>Criar meta</button>
      <span className="mu" style={{ fontSize: 13 }}>No máximo 3 metas em aberto. Metas de zona dependem do mapa de calor (4 cantos marcados no envio).</span>
    </section>
  );
}

export default function Evolution() {
  const hist = useAnalysisHistory();
  const data = hist.data ?? [];
  const ev = skillEvolution(data).filter((e) => e.points.length > 0);
  const zones = data.map((a) => ({ a, z: zoneShares(a.heat) })).filter((x) => x.z);
  return (
    <>
      <h1>Evolução</h1>
      {hist.isLoading && <span className="mu">Carregando…</span>}
      {data.length < 2 && !hist.isLoading && <div className="card mu">Com 2 ou mais análises concluídas, mostramos aqui como você evoluiu. Para comparar de verdade, filme o mesmo tipo de situação (ex.: o mesmo treino de saque) em cada vídeo.</div>}
      <SuggestedGoal />
      {ev.length > 0 && (
        <section className="card">
          <h2>Por habilidade</h2>
          <span className="mu" style={{ fontSize: 13 }}>Parcela de pontos fortes entre o que a IA observou em cada vídeo. É uma contagem de observações, não uma nota, e com poucos vídeos pode oscilar. Variações menores que 20 pontos aparecem como estáveis.</span>
          {ev.map((e) => (
            <div key={e.skill} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 4, alignItems: "center" }}>
              <div style={{ minWidth: 0 }}><b>{e.label}</b> <span style={{ color: TREND[e.trend][1], fontSize: 13 }}>{TREND[e.trend][0]}{e.delta != null ? ` (${e.delta > 0 ? "+" : ""}${e.delta} pontos)` : ""}</span>
                <div className="mu" style={{ fontSize: 12 }}>{e.points.map((p) => `${fmt(p.date)}: ${p.share ?? "–"}%`).join(" · ")}</div></div>
              <Spark values={e.points.map((p) => p.share)} />
            </div>
          ))}
        </section>
      )}
      {zones.length > 0 && (
        <section className="card">
          <h2>Posição medida em quadra</h2>
          <span className="mu" style={{ fontSize: 13 }}>% do tempo, vindo do mapa de calor de cada vídeo.</span>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", fontSize: 14, borderCollapse: "collapse" }}>
              <thead><tr className="mu" style={{ textAlign: "left" }}><th>Vídeo</th><th>Rede</th><th>Meio</th><th>Fundo</th></tr></thead>
              <tbody>{zones.map(({ a, z }) => <tr key={a.job}><td><Link to={`/analysis/${a.job}`}>{fmt(a.date)} · {a.title.slice(0, 18)}</Link></td><td>{z!.depth.rede}%</td><td>{z!.depth.meio}%</td><td>{z!.depth.fundo}%</td></tr>)}</tbody>
            </table>
          </div>
        </section>
      )}
      <Goals hist={data} />
      <Link to="/training" className="card"><b>Plano de treino</b><span className="mu">Transforme as oportunidades em treinos da semana e acompanhe sua constância.</span></Link>
    </>
  );
}
