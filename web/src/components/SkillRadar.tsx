import { RADAR_SKILLS, SKILL_LABEL, type SkillRow } from "../lib/skills";

const SHORT: Record<string, string> = { posicionamento: "Posição", deslocamento: "Desloc.", devolucao: "Devolução" };

/** Radar por habilidade: verde = pontos fortes, âmbar = oportunidades. Contagem do que a IA observou, não uma nota. */
export function SkillRadar({ rows }: { rows: SkillRow[] }) {
  const by = new Map(rows.map((r) => [r.skill, r]));
  const n = RADAR_SKILLS.length;
  const max = Math.max(1, ...RADAR_SKILLS.map((k) => Math.max(by.get(k)?.strengths ?? 0, by.get(k)?.improvements ?? 0)));
  const R = 74, C = 120;
  const pt = (i: number, v: number) => { const a = (-90 + (360 / n) * i) * Math.PI / 180; return [C + Math.cos(a) * R * v, C + Math.sin(a) * R * v]; };
  const poly = (key: "strengths" | "improvements") => RADAR_SKILLS.map((k, i) => pt(i, (by.get(k)?.[key] ?? 0) / max).join(",")).join(" ");
  const rings = [0.25, 0.5, 0.75, 1];
  return (
    <figure style={{ margin: 0 }}>
      <svg viewBox="-30 -4 300 248" width="100%" style={{ maxWidth: 340, display: "block", margin: "0 auto" }} role="img" aria-label="Radar por habilidade: pontos fortes e oportunidades">
        {rings.map((r) => <polygon key={r} points={RADAR_SKILLS.map((_, i) => pt(i, r).join(",")).join(" ")} fill="none" stroke="currentColor" strokeOpacity={0.2} />)}
        {RADAR_SKILLS.map((_, i) => { const [x, y] = pt(i, 1); return <line key={i} x1={C} y1={C} x2={x} y2={y} stroke="currentColor" strokeOpacity={0.2} />; })}
        <polygon points={poly("improvements")} fill="#fbbf2433" stroke="#fbbf24" strokeWidth={2} />
        <polygon points={poly("strengths")} fill="#4ade8033" stroke="#4ade80" strokeWidth={2} />
        {RADAR_SKILLS.map((k, i) => {
          const [x, y] = pt(i, 1.22); const r = by.get(k);
          const anchor = x < C - 6 ? "end" : x > C + 6 ? "start" : "middle";
          return <text key={k} x={x} y={y} textAnchor={anchor} fontSize="11" fill="currentColor">
            <tspan x={x} dy={y > C + 6 ? "0.5em" : y < C - 6 ? "-0.3em" : "0"}>{SHORT[k] ?? SKILL_LABEL[k]}</tspan>
            {r && <tspan x={x} dy="1.25em" fontSize="10" fillOpacity={0.7}>{r.strengths} / {r.improvements}</tspan>}
          </text>;
        })}
      </svg>
      <figcaption className="mu" style={{ fontSize: 13, textAlign: "center", display: "grid", gap: 2 }}>
        <span><b style={{ color: "#4ade80" }}>■</b> pontos fortes &nbsp; <b style={{ color: "#fbbf24" }}>■</b> oportunidades</span>
        <span>Números: fortes / oportunidades. É contagem da IA, não nota.</span>
      </figcaption>
    </figure>
  );
}
