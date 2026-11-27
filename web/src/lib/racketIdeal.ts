// Características ideais de raquete a partir do perfil e, quando existem, das análises. Regras simples e explicáveis; sem IA e sem custo.
export type Shape = "redonda" | "gota" | "diamante";
export type Balance = "baixo" | "medio" | "alto";
export type Weight = "leve" | "medio" | "pesado";
export type IdealInput = {
  level: "iniciante" | "intermediario" | "avancado" | null;
  style?: string | null;
  injuries?: string[];                       // só quando o usuário deu consentimento
  skills?: { skill: string; strengths: number; improvements: number }[]; // somadas de todas as análises
  analyses?: number;
  netShare?: number | null;                  // % do tempo na zona da rede, média das análises com mapa de calor
  levelDeduced?: boolean;                    // nível vindo do perfil de competição, não informado
  styleDeduced?: boolean;                    // estilo vindo do tempo na rede, não informado
};
export type Ideal = {
  shape: Shape; balance: Balance; weight: Weight;
  features: string[];                        // recursos a procurar
  reasons: { text: string; basis: "perfil" | "analises" }[];
  caution: string | null;
  basis: string;                             // em que se baseia
  confidence: "baixa" | "media";
};

const ARM = ["punho", "cotovelo", "ombro", "braco", "mao_dedos"];
const LOWER = ["tornozelo", "joelho", "coxa_panturrilha", "quadril", "lombar"];
const lead = (skills: IdealInput["skills"], names: string[]) => {
  const rows = (skills ?? []).filter((r) => names.includes(r.skill));
  return { s: rows.reduce((a, r) => a + r.strengths, 0), o: rows.reduce((a, r) => a + r.improvements, 0) };
};

export function idealRacket(i: IdealInput): Ideal | null {
  if (!i.level) return null;
  const base: Record<NonNullable<IdealInput["level"]>, [Shape, Balance, Weight]> = {
    iniciante: ["redonda", "baixo", "leve"], intermediario: ["gota", "medio", "medio"], avancado: ["diamante", "alto", "medio"],
  };
  let [shape, balance, weight] = base[i.level];
  const reasons: Ideal["reasons"] = [];
  const features: string[] = ["Cabo confortável e com boa aderência"];
  const why = (text: string, basis: "perfil" | "analises" = "perfil") => reasons.push({ text, basis });

  why(i.level === "iniciante" ? "No começo, ponto ideal maior e equilíbrio baixo ajudam a ganhar consistência." : i.level === "intermediario" ? "No nível intermediário, o formato gota equilibra controle e potência." : "No nível avançado, quem já controla a bola costuma buscar mais potência.");
  if (i.style === "ofensivo" && shape !== "diamante" && i.level !== "iniciante") { shape = "diamante"; balance = balance === "baixo" ? "medio" : balance; why(i.styleDeduced ? "Pelos seus vídeos você joga mais perto da rede, um estilo ofensivo: combina com mais potência." : "Seu estilo ofensivo combina com mais potência."); }
  if (i.style === "defensivo") { if (shape === "diamante") shape = "gota"; if (balance === "alto") balance = "medio"; features.push("Mais controle"); why(i.styleDeduced ? "Pelos seus vídeos você joga mais atrás, um estilo defensivo: combina com mais controle." : "Seu estilo defensivo combina com mais controle."); }

  const n = i.analyses ?? 0;
  if (n > 0) {
    const ctl = lead(i.skills, ["defesa", "devolucao", "posicionamento", "deslocamento"]);
    if (ctl.o > ctl.s && ctl.o >= 2) { if (balance === "alto") balance = "medio"; else if (balance === "medio" && i.level === "iniciante") balance = "baixo"; features.push("Mais controle"); why(`Nas suas ${n} análise(s), defesa, devolução e movimentação têm mais oportunidades que pontos fortes: mais controle ajuda.`, "analises"); }
    const pw = lead(i.skills, ["smash", "saque"]);
    if (pw.s > pw.o && pw.s >= 2 && i.level !== "iniciante" && balance === "baixo") { balance = "medio"; why("Smash e saque aparecem como pontos fortes: dá para ganhar um pouco de potência.", "analises"); }
    const vol = lead(i.skills, ["voleio"]);
    if (vol.o > vol.s && vol.o >= 1) { if (weight === "pesado") weight = "medio"; features.push("Boa manobrabilidade na rede"); why("O voleio tem oportunidades: raquete mais manobrável ajuda na rede.", "analises"); }
  }
  if (i.netShare != null && i.netShare >= 50) { if (weight === "pesado") weight = "medio"; features.push("Boa manobrabilidade na rede"); why(`Você passa cerca de ${Math.round(i.netShare)}% do tempo perto da rede: manobrabilidade pesa a favor.`, "analises"); }

  const arm = (i.injuries ?? []).filter((x) => ARM.includes(x)), lower = (i.injuries ?? []).filter((x) => LOWER.includes(x));
  let caution: string | null = null;
  if (arm.length) {
    if (balance === "alto") balance = "medio"; if (weight === "pesado") weight = "medio";
    features.push("Tecnologia de absorção de vibração (pode ajudar)");
    why("Você informou dor ou lesão no braço/punho/ombro: equilíbrio mais baixo e peso menor aliviam a carga.");
    caution = "A raquete pode ajudar, mas não trata lesão. Combine com orientação de fisioterapeuta ou médico do esporte.";
  }
  if (lower.length) caution = (caution ? caution + " " : "") + "Dor em perna, tornozelo ou quadril não se resolve com a raquete: vale falar com um profissional e olhar calçado e preparo físico.";

  const uniq = [...new Set(features)];
  return {
    shape, balance, weight, features: uniq, reasons, caution,
    basis: (n > 0 ? `Seu perfil + ${n} análise${n > 1 ? "s" : ""} de vídeo` : "Seu perfil. Envie vídeos para refinar.") + (i.levelDeduced ? " Nível deduzido do seu perfil de competição." : ""),
    confidence: n >= 2 ? "media" : "baixa",
  };
}
