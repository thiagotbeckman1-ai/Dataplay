import { RADAR_SKILLS, SKILL_LABEL, type SkillRow } from "../lib/skills";

/** Radar por habilidade: verde = pontos fortes, âmbar = oportunidades. Contagem do que a IA observou, não uma nota. */
export function SkillRadar({ rows }: { rows: SkillRow[] }) {
  const by = new Map(rows.map((r) => [r.skill, r]));
  const n = RADAR_SKILLS.length;
  const max = Math.max(1, ...RADAR_SKILLS.map((k) => Math.max(by.get(k)?.strengths ?? 0, by.get(k)?.improvements ?? 0)));
  const R = 78, C = 120;
  const pt = (i: number, v: number) => { const a = (-90 + (360 / n) * i) * Math.PI / 180; return [C + Math.cos(a) * R * v, C + Math.sin(a) * R * v]; };
  const poly = (key: "strengths" | "improvements") => RADAR_SKILLS.map((k, i) => pt(i, (by.get(k)?.[key] ?? 0) / max).join(",")).join(" ");
  const rings = [0.25, 0.5, 0.75, 1];
  return (
    <figure style={{ margin: 0 }}>
      <svg viewBox="0 0 240 240" width="100%" style={{ maxWidth: 340, display: "block", margin: "0 auto" }} role="img" aria-label="Radar por habilidade: pontos fortes e oportunidades">
        {rings.map((r) => <polygon key={r} points={RADAR_SKILLS.map((_, i) => pt(i, r).join(",")).join(" ")} fill="none" stroke="#ffffff22" />)}
        {RADAR_SKILLS.map((_, i) => { const [x, y] = pt(i, 1); return <line key={i} x1={C} y1={C} x2={x} y2={y} stroke="#ffffff22" />; })}
        <polygon points={poly("improvements")} fill="#fbbf2433" stroke="#fbbf24" strokeWidth={2} />
        <polygon points={poly("strengths")} fill="#4ade8033" stroke="#4ade80" strokeWidth={2} />
        {RADAR_SKILLS.map((k, i) => {
          const [x, y] = pt(i, 1.2); const r = by.get(k);
          return <text key={k} x={x} y={y} textAnchor={x < C - 4 ? "end" : x > C + 4 ? "start" : "middle"} dominantBaseline="middle" fontSize="10" fill="currentColor">
            {SKILL_LABEL[k]}{r ? ` ${r.strengths}/${r.improvements}` : ""}
          </text>;
        })}
      </svg>
      <figcaption className="mu" style={{ fontSize: 13, textAlign: "center" }}>
        <b style={{ color: "#4ade80" }}>■</b> pontos fortes &nbsp; <b style={{ color: "#fbbf24" }}>■</b> oportunidades. Números: fortes/oportunidades. Contagem da IA, não nota.
      </figcaption>
    </figure>
  );
}
