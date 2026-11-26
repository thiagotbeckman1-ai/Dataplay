export const SKILL_LABEL: Record<string, string> = {
  saque: "Saque", devolucao: "Devolução", voleio: "Voleio", smash: "Smash", defesa: "Defesa",
  posicionamento: "Posicionamento", deslocamento: "Deslocamento", outros: "Outros",
};
type F = { skill?: string; text?: string; title?: string };
/** Palavras-chave para análises antigas, que ainda não tinham o campo "skill". */
const KEYWORDS: [string, RegExp][] = [
  ["devolucao", /devol|resto\b|return/i], ["saque", /saque|sacar|serv(e|ice)|lan[çc]amento da bola/i],
  ["smash", /smash|batida|cortada/i], ["voleio", /voleio|voley|vôlei|rede|bloqueio/i],
  ["defesa", /defesa|defend|bola baixa|recuper/i], ["deslocamento", /desloca|movimenta|passada|p[ée]s\b|corrida|agilidade/i],
  ["posicionamento", /posicion|posi[çc][ãa]o|cobertura|espa[çc]o|quadra/i],
];
export const inferSkill = (text?: string): string | null => KEYWORDS.find(([, re]) => text && re.test(text))?.[0] ?? null;
export const RADAR_SKILLS = ["saque", "devolucao", "voleio", "smash", "defesa", "posicionamento", "deslocamento"] as const;

export type SkillRow = { skill: string; label: string; strengths: number; improvements: number };

/** Conta pontos fortes e oportunidades por habilidade (só o que a IA registrou com evidência; sem notas inventadas). */
export function skillRows(strengths: unknown, improvements: unknown): SkillRow[] {
  const m = new Map<string, SkillRow>();
  const add = (list: unknown, key: "strengths" | "improvements") => {
    for (const x of Array.isArray(list) ? (list as F[]) : []) {
      if (!x || typeof x !== "object") continue;
      const k = typeof x.skill === "string" && x.skill in SKILL_LABEL && x.skill !== "outros" ? x.skill : inferSkill(x.text ?? x.title);
      if (!k) continue;
      const r = m.get(k) ?? { skill: k, label: SKILL_LABEL[k], strengths: 0, improvements: 0 };
      r[key]++; m.set(k, r);
    }
  };
  add(strengths, "strengths"); add(improvements, "improvements");
  return [...m.values()].sort((a, b) => b.strengths + b.improvements - (a.strengths + a.improvements) || a.label.localeCompare(b.label));
}
