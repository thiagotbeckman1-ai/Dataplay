import { useAnalysisHistory, useProfile } from "../lib/queries";
import { idealRacket } from "../lib/racketIdeal";
import { skillRows } from "../lib/skills";
import { zoneShares } from "../lib/zones";

const LABEL = { shape: { redonda: "Redonda", gota: "Gota", diamante: "Diamante" }, balance: { baixo: "baixo", medio: "médio", alto: "alto" }, weight: { leve: "leve", medio: "médio", pesado: "pesado" } } as const;

/** Raquete ideal para o seu perfil; ganha precisão a cada análise de vídeo. Regras simples, sem IA. */
export default function RacketIdeal() {
  const profile = useProfile(), hist = useAnalysisHistory();
  const p = profile.data as Record<string, unknown> | undefined;
  if (!p) return null;
  const rows = skillRows((hist.data ?? []).flatMap((a) => (Array.isArray(a.strengths) ? a.strengths : [])), (hist.data ?? []).flatMap((a) => (Array.isArray(a.improvements) ? a.improvements : [])));
  const nets = (hist.data ?? []).map((a) => zoneShares(a.heat)?.depth.rede).filter((x): x is number => typeof x === "number");
  const avgNet = nets.length ? nets.reduce((a, b) => a + b, 0) / nets.length : null;
  const LV = ["iniciante", "intermediario", "avancado"] as const, FROM_COMP: Record<string, (typeof LV)[number]> = { recreativo: "iniciante", torneios_locais: "intermediario", competitivo: "avancado" };
  const declared = LV.find((l) => l === p.skill_level), level = declared ?? FROM_COMP[p.competition_level as string] ?? null;
  const style = (p.play_style as string | null) ?? (avgNet == null ? null : avgNet >= 55 ? "ofensivo" : avgNet <= 25 ? "defensivo" : null);
  const ideal = idealRacket({
    level, levelDeduced: !declared && !!level, style, styleDeduced: !p.play_style && !!style,
    injuries: p.health_consent_at ? ((p.injuries as string[]) ?? []) : [],
    skills: rows, analyses: hist.data?.length ?? 0, netShare: avgNet,
  });
  if (!ideal) return <section className="card"><h2>Raquete ideal para você</h2><span className="mu">Informe seu nível de jogo no Perfil para ver as características ideais.</span></section>;
  return (
    <section className="card" aria-label="Raquete ideal">
      <h2>Raquete ideal para você</h2>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <span className="chip">Formato: {LABEL.shape[ideal.shape]}</span>
        <span className="chip">Equilíbrio: {LABEL.balance[ideal.balance]}</span>
        <span className="chip">Peso: {LABEL.weight[ideal.weight]}</span>
      </div>
      <b>Recursos para procurar</b>
      <ul style={{ margin: 0, paddingLeft: 18 }}>{ideal.features.map((f) => <li key={f}>{f}</li>)}</ul>
      <b>Por que essas características</b>
      <ul style={{ margin: 0, paddingLeft: 18 }}>{ideal.reasons.map((r, i) => <li key={i}>{r.text}{r.basis === "analises" && <span className="mu"> (das suas análises)</span>}</li>)}</ul>
      {ideal.caution && <div className="card er" role="note" style={{ margin: 0 }}>{ideal.caution}</div>}
      <span className="mu" style={{ fontSize: 13 }}>Baseado em: {ideal.basis} · confiança {ideal.confidence === "media" ? "média" : "baixa"}. É uma orientação geral e muda conforme você envia novos vídeos.</span>
    </section>
  );
}
