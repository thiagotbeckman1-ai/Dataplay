import { skillRows } from "../lib/skills";

/** Gráfico-resumo: por habilidade, quantos pontos fortes (verde) e oportunidades (âmbar) foram observados no vídeo. */
export function SkillSummary({ strengths, improvements }: { strengths: unknown; improvements: unknown }) {
  const rows = skillRows(strengths, improvements);
  if (!rows.length) return null;
  const max = Math.max(...rows.map((r) => r.strengths + r.improvements));
  return (
    <div>
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }} aria-label="Resumo por habilidade">
        {rows.map((r) => (
          <li key={r.skill} style={{ display: "grid", gridTemplateColumns: "110px 1fr auto", gap: 8, alignItems: "center", fontSize: 14 }}>
            <span>{r.label}</span>
            <span style={{ display: "flex", height: 14, borderRadius: 7, overflow: "hidden", background: "#80808033" }} aria-hidden>
              <i style={{ width: `${(r.strengths / max) * 100}%`, background: "#4ade80" }} />
              <i style={{ width: `${(r.improvements / max) * 100}%`, background: "#fbbf24" }} />
            </span>
            <span className="mu">{r.strengths} ✔ · {r.improvements} ↗</span>
          </li>
        ))}
      </ul>
      <span className="mu" style={{ fontSize: 13 }}>✔ ponto forte · ↗ oportunidade de evolução. Contagem do que a IA observou nos quadros analisados, não uma nota.</span>
    </div>
  );
}
