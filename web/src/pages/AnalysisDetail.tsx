import { Link, useNavigate, useParams } from "react-router-dom";
import SuggestedGoal from "../components/SuggestedGoal";
import ZoneBars from "../components/ZoneBars";
import DeleteAnalysis from "../components/DeleteAnalysis";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "../lib/supabase";
import HeatMap, { type HeatData } from "../components/HeatMap";
import { STATUS_LABEL } from "../lib/status";
import { SkillRadar } from "../components/SkillRadar";
import { skillRows } from "../lib/skills";
import { HighlightCard } from "../components/HighlightCard";
import IntensityCard from "../components/IntensityCard";
import ReportPdfButton from "../components/ReportPdfButton";
import PoseCard from "../components/PoseCard";

// Mostradas no card "Intensidade e ritmo"; não repetem na lista de métricas.
const IN_CARD = new Set(["intensity_timeline", "performance_drop", "recovery_time", "high_intensity_share", "pose_moments"]);

const ACTIVE = ["awaiting_upload", "queued", "processing"];
const fmtDistance = (m: number) => (!Number.isFinite(m) ? "–" : m >= 1000 ? `${(m / 1000).toFixed(2).replace(".", ",")} km` : `${Math.round(m)} m`);
const mmss = (n: number) => `${Math.floor(n / 60)}:${String(Math.round(n % 60)).padStart(2, "0")}`;

function line(x: unknown): string {
  if (typeof x === "string") return x;
  if (x && typeof x === "object") {
    const o = x as { text?: string; title?: string; description?: string; evidence_timestamps?: number[]; confidence?: string };
    return [o.text ?? o.title, o.description, o.evidence_timestamps?.length ? `(${o.evidence_timestamps.map(mmss).join(", ")})` : "", o.confidence ? `· confiança ${o.confidence}` : ""].filter(Boolean).join(" ");
  }
  return String(x);
}

function Section({ title, items, bare }: { title: string; items: unknown; bare?: boolean }) {
  const arr = Array.isArray(items) ? items : [];
  if (!arr.length) return null;
  const list = <ul>{arr.map((x, i) => <li key={i}>{line(x)}</li>)}</ul>;
  return bare ? <div><h3 style={{ margin: "12px 0 4px" }}>{title}</h3>{list}</div> : <section className="card"><h2>{title}</h2>{list}</section>;
}

type Metric = { data?: unknown; label?: string; status: "calculated" | "unavailable"; value?: string | number; confidence?: number; reason?: string };

function heatReason(tracking: { corners?: unknown } | null, m?: Metric): string {
  if (!tracking) return "Este vídeo foi enviado sem marcar o jogador na quadra. Ao enviar, toque em você e nos 4 cantos da quadra para gerar o mapa de calor.";
  if (!tracking.corners) return "Faltou marcar os 4 cantos da quadra ao enviar o vídeo.";
  return m?.reason ?? "O rastreamento do jogador não pôde ser concluído.";
}

export default function AnalysisDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const job = useQuery({
    queryKey: ["job", id],
    queryFn: async () => { const { data, error } = await supabase.from("analysis_jobs").select("*").eq("id", id!).single(); if (error) throw error; return data; },
    refetchInterval: (q) => (q.state.data && ACTIVE.includes(q.state.data.status) ? 5000 : false),
  });
  const result = useQuery({
    queryKey: ["result", id], enabled: job.data?.status === "completed",
    queryFn: async () => { const { data, error } = await supabase.from("analysis_results").select("*").eq("analysis_job_id", id!).maybeSingle(); if (error) throw error; return data; },
  });

  if (job.isLoading) return <span className="mu">Carregando…</span>;
  if (job.isError || !job.data) return <div className="card">Não encontramos esta análise.</div>;
  const j = job.data, rs = result.data;
  const all = (rs?.metrics ?? {}) as Record<string, Metric>;
  const heat = all.court_heatmap?.status === "calculated" ? (all.court_heatmap.data as HeatData | undefined) : undefined;
  const metrics = Object.entries(all).filter(([k]) => !(k === "court_heatmap" && heat) && !IN_CARD.has(k));

  return (
    <>
      <section className="card">
        <span className="print-only mu">DataPlay · Relatório de análise · {new Date(j.created_at).toLocaleDateString("pt-BR")}</span>
        <h1>{j.title}</h1>
        <b style={{ color: j.status === "failed" ? "var(--danger)" : "var(--brand)" }}>{STATUS_LABEL[j.status] ?? j.status}</b>
        {j.status === "queued" && <span className="mu">Seu vídeo foi recebido e aguarda processamento. Avisaremos quando o resultado estiver pronto.</span>}
        {j.status === "processing" && <span className="mu">Analisando… {j.progress}%</span>}
        {j.status === "failed" && <span>A análise falhou{j.error_message ? `: ${j.error_message}` : ""}. Se foi uma falha técnica, o crédito é devolvido.</span>}
        {j.status === "cancelled" && <span className="mu">Análise cancelada. O crédito foi devolvido.</span>}
      </section>
      {rs && (
        <>
          <ReportPdfButton
            fileName={`DataPlay - ${j.title.replace(/[\\/:*?"<>|]/g, "").slice(0, 60)}.pdf`}
            input={() => ({ title: j.title, date: new Date(j.created_at).toLocaleDateString("pt-BR"), summary: rs.summary, strengths: rs.strengths, improvements: rs.improvement_areas, exercises: rs.exercises, metrics: all })}
          />
          <section className="card">
            <h2>Resumo</h2>
            {rs.summary && <span>{rs.summary}</span>}
            <SkillRadar rows={skillRows(rs.strengths, rs.improvement_areas)} />
          </section>
          <details className="card more">
            <summary style={{ cursor: "pointer", fontWeight: 600 }}>Ver análise completa, com os segundos apontados</summary>
            <Section title="Pontos fortes" items={rs.strengths} bare />
            <Section title="Oportunidades de evolução" items={rs.improvement_areas} bare />
            <Section title="Técnica" items={rs.technical_findings} bare />
            <Section title="Decisões táticas" items={rs.tactical_findings} bare />
            <Section title="Exercícios recomendados" items={rs.exercises} bare />
            <SuggestedGoal onlyJob={j.id} />
            <Link to="/training" className="btn ghost" style={{ textAlign: "center" }}>Montar meu plano de treino com estes exercícios</Link>
          </details>
          <HighlightCard analysisId={j.id} title={j.title} hasCorners={!!(j.tracking as { corners?: unknown } | null)?.corners} />
          {heat && heat.seconds?.length > 0 ? (
            <section className="card"><h2>Mapa de calor</h2>
              <HeatMap data={heat} />
              {(all.distance_m?.status === "calculated" || all.sprints?.status === "calculated") && (
                <div className="kpis">
                  {all.distance_m?.status === "calculated" && <div className="kpi"><b>{fmtDistance(Number(all.distance_m.value))}</b><span>distância percorrida (trechos rastreados)</span></div>}
                  {all.sprints?.status === "calculated" && <div className="kpi"><b>{String(all.sprints.value)}</b><span>arrancadas (≥ 3 m/s)</span></div>}
                </div>
              )}
              <ZoneBars data={heat} />
              <span className="mu">{all.court_heatmap.value}. Quanto mais forte a cor, mais tempo você ficou ali. Posições estimadas pelos pés, a partir da marcação da quadra.</span>
            </section>
          ) : (
            <section className="card"><h2>Mapa de calor</h2>
              <span className="mu">Indisponível nesta análise. {heatReason(j.tracking as { corners?: unknown } | null, all.court_heatmap)}</span>
            </section>
          )}
          <PoseCard metric={all.pose_moments} />
          <IntensityCard metrics={all} />
          {metrics.length > 0 && (
            <section className="card"><h2>Métricas</h2>
              {metrics.map(([k, m]) => m.status === "calculated"
                ? <span key={k}>{m.label ?? k}: {String(m.value)}{typeof m.confidence === "number" ? ` (confiança ${Math.round(m.confidence * 100)}%)` : ""}</span>
                : <span key={k} className="mu">{m.label ?? k}: indisponível{m.reason ? ` — ${m.reason}` : ""}</span>)}
            </section>
          )}
          <Section title="Limitações e confiança" items={rs.confidence_notes} />
        </>
      )}
      {!ACTIVE.includes(j.status) && <section className="card no-print"><DeleteAnalysis jobId={j.id} onDeleted={() => nav("/history")} /></section>}
    </>
  );
}
