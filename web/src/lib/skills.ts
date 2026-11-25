export const SKILL_LABEL: Record<string, string> = {
  saque: "Saque", devolucao: "Devolução", voleio: "Voleio", smash: "Smash", defesa: "Defesa",
  posicionamento: "Posicionamento", deslocamento: "Deslocamento", outros: "Outros",
};
type F = { skill?: string; text?: string; title?: string };
export type SkillRow = { skill: string; label: string; strengths: number; improvements: number };

/** Conta pontos fortes e oportunidades por habilidade (só o que a IA registrou com evidência; sem notas inventadas). */
export function skillRows(strengths: unknown, improvements: unknown): SkillRow[] {
  const m = new Map<string, SkillRow>();
  const add = (list: unknown, key: "strengths" | "improvements") => {
    for (const x of Array.isArray(list) ? (list as F[]) : []) {
      const k = x && typeof x === "object" && typeof x.skill === "string" && x.skill in SKILL_LABEL ? x.skill : null;
      if (!k) continue;
      const r = m.get(k) ?? { skill: k, label: SKILL_LABEL[k], strengths: 0, improvements: 0 };
      r[key]++; m.set(k, r);
    }
  };
  add(strengths, "strengths"); add(improvements, "improvements");
  return [...m.values()].sort((a, b) => b.strengths + b.improvements - (a.strengths + a.improvements) || a.label.localeCompare(b.label));
}
