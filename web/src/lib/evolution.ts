import { skillRows, RADAR_SKILLS, SKILL_LABEL } from "./skills.ts";

export type AnalysisSkills = { job: string; date: string; title: string; strengths: unknown; improvements: unknown };
export type SkillPoint = { job: string; date: string; strengths: number; improvements: number; share: number | null };
export type Trend = "melhorou" | "piorou" | "estavel" | "poucos_dados";
export type SkillEvolution = { skill: string; label: string; points: SkillPoint[]; trend: Trend; delta: number | null };

/** Parcela de pontos fortes entre tudo o que a IA registrou na habilidade (0–100). Sem registros: null. */
export const share = (s: number, o: number) => (s + o > 0 ? Math.round((s / (s + o)) * 100) : null);

/**
 * Evolução por habilidade: compara a análise mais recente com a média das anteriores. Com menos de 2 análises que citem
 * a habilidade, não conclui nada ("poucos dados"). Variação de 20 pontos ou mais conta como mudança, por serem poucas observações por vídeo.
 */
export function skillEvolution(analyses: AnalysisSkills[]): SkillEvolution[] {
  const sorted = [...analyses].sort((a, b) => a.date.localeCompare(b.date));
  const rows = sorted.map((a) => ({ a, by: new Map(skillRows(a.strengths, a.improvements).map((r) => [r.skill, r])) }));
  return RADAR_SKILLS.map((skill) => {
    const points: SkillPoint[] = rows.flatMap(({ a, by }) => {
      const r = by.get(skill);
      return r ? [{ job: a.job, date: a.date, strengths: r.strengths, improvements: r.improvements, share: share(r.strengths, r.improvements) }] : [];
    });
    if (points.length < 2) return { skill, label: SKILL_LABEL[skill], points, trend: "poucos_dados" as Trend, delta: null };
    const last = points[points.length - 1], prev = points.slice(0, -1);
    const prevAvg = prev.reduce((a, p) => a + (p.share ?? 0), 0) / prev.length;
    const delta = Math.round((last.share ?? 0) - prevAvg);
    return { skill, label: SKILL_LABEL[skill], points, delta, trend: delta >= 20 ? "melhorou" : delta <= -20 ? "piorou" : "estavel" };
  });
}

export type Goal = { id: string; kind: "skill_share" | "zone_rede" | "zone_fundo"; skill: string | null; target: number; baseline: number | null; created_at: string; achieved_at: string | null };
export type GoalProgress = { current: number | null; pct: number; achieved: boolean };

export const GOAL_LABEL = (g: Pick<Goal, "kind" | "skill" | "target">) =>
  g.kind === "skill_share" ? `${SKILL_LABEL[g.skill ?? "outros"]}: pelo menos ${g.target}% de pontos fortes`
  : g.kind === "zone_rede" ? `Passar pelo menos ${g.target}% do tempo na zona da rede`
  : `Passar no máximo ${g.target}% do tempo no fundo da quadra`;

/** Progresso de uma meta com o valor mais recente medido (de uma análise feita depois de criar a meta). */
export function goalProgress(g: Goal, current: number | null): GoalProgress {
  if (current == null) return { current: null, pct: 0, achieved: false };
  const atMost = g.kind === "zone_fundo";
  const achieved = atMost ? current <= g.target : current >= g.target;
  const base = g.baseline ?? (atMost ? 100 : 0);
  const span = Math.abs(g.target - base) || 1;
  const done = atMost ? base - current : current - base;
  return { current, achieved, pct: achieved ? 100 : Math.max(0, Math.min(99, Math.round((done / span) * 100))) };
}

export type GoalSuggestion = { skill: string; label: string; baseline: number; target: number };
/** Meta sugerida a partir da análise mais recente: a habilidade com mais oportunidades (e menor parcela de pontos fortes), com meta realista. */
export function suggestGoal(analyses: AnalysisSkills[], goals: Pick<Goal, "kind" | "skill" | "achieved_at">[]): GoalSuggestion | null {
  const last = [...analyses].sort((a, b) => a.date.localeCompare(b.date)).pop();
  if (!last) return null;
  const open = new Set(goals.filter((g) => g.kind === "skill_share" && !g.achieved_at).map((g) => g.skill));
  const c = skillRows(last.strengths, last.improvements)
    .filter((r) => r.improvements >= 1 && !open.has(r.skill) && (share(r.strengths, r.improvements) ?? 0) < 60)
    .sort((a, b) => b.improvements - a.improvements || (share(a.strengths, a.improvements) ?? 0) - (share(b.strengths, b.improvements) ?? 0))[0];
  if (!c) return null;
  const baseline = share(c.strengths, c.improvements) ?? 0;
  const target = Math.min(80, Math.max(60, Math.round((baseline + 25) / 5) * 5));
  return { skill: c.skill, label: c.label, baseline, target };
}
