import { mmss, poseChecks, poseMoments, SKILL_NAME } from "../lib/pose";

type Metric = { status?: string; data?: unknown; reason?: string };

/** Lances com o esqueleto do corpo desenhado, ângulos medidos e checklist do golpe. */
export default function PoseCard({ metric }: { metric: Metric | undefined }) {
  if (!metric) return null;
  const moments = poseMoments(metric);
  if (!moments.length) {
    return metric.status === "unavailable"
      ? <section className="card"><h2>Técnica do corpo</h2><span className="mu">Indisponível nesta análise. {metric.reason}</span></section>
      : null;
  }
  return (
    <section className="card">
      <h2>Técnica do corpo</h2>
      {moments.map((m, i) => {
        const checks = poseChecks(m);
        return (
          <div key={i} className="pose">
            {m.image && <img src={m.image} alt={`Esqueleto do jogador no ${SKILL_NAME[m.skill] ?? "lance"} aos ${mmss(m.t)}`} />}
            <div style={{ display: "grid", gap: 6, alignContent: "start" }}>
              <b>{SKILL_NAME[m.skill] ?? "Lance"} · {mmss(m.t)}</b>
              <span className="mu" style={{ fontSize: 13 }}>{m.label}</span>
              <div className="pose-stats">
                {m.knee_flex_deg !== null && <span><b>{m.knee_flex_deg}°</b> flexão do joelho</span>}
                {m.arm_ext_deg !== null && <span><b>{m.arm_ext_deg}°</b> cotovelo no ponto mais alto</span>}
                {m.contact_above_head !== null && <span><b>{m.contact_above_head ? "Sim" : "Não"}</b> contato acima da cabeça</span>}
              </div>
              {checks.length > 0 && (
                <ul className="checks">
                  {checks.map((c, k) => <li key={k} className={c.ok ? "good" : "warn"}><span className="tag">{c.ok ? "✓ Bom" : "! Atenção"}</span><b>{c.title}</b><span className="mu">{c.detail}</span></li>)}
                </ul>
              )}
            </div>
          </div>
        );
      })}
      <span className="mu" style={{ fontSize: 13 }}>Pontos do corpo detectados por um modelo de pose nos lances que a análise apontou. Ângulos são estimativas a partir de uma única câmera: use para acompanhar sua evolução.</span>
    </section>
  );
}
