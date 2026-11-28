// Estilos dos vídeos para redes sociais. Módulo PURO (testável): decide efeitos e frases de narração por estilo.
import type { Kind, Moment } from "./moments.ts";

export type StyleId = "narrador" | "cinematico" | "coach";
export type VoiceId = "masculina" | "feminina" | "sem_voz";
export type StyleCfg = {
  hook: string | null;       // texto grande nos primeiros 2 s
  replays: number;           // quantos replays em câmera lenta (nos melhores pontos fortes)
  slow: number;              // velocidade do replay (0.5 = metade)
  pushIn: number;            // zoom lento (0 = sem zoom); 0.08 = 8%
  sfx: boolean;              // swoosh/impacto sintetizados
  endLine: string;           // frase final no cartão de encerramento
  maxTotal: number;          // duração máxima dos trechos (s), sem contar replays e encerramento
};

export const STYLES: Record<StyleId, StyleCfg> = {
  narrador: { hook: "VOCÊ NÃO VAI ACREDITAR NESSA JOGADA!", replays: 2, slow: 0.5, pushIn: 0.08, sfx: true, endLine: "ISSO É BEACH TENNIS!", maxTotal: 32 },
  cinematico: { hook: "BEACH TENNIS", replays: 2, slow: 0.4, pushIn: 0.1, sfx: true, endLine: "Cada ponto conta uma história.", maxTotal: 32 },
  coach: { hook: null, replays: 0, slow: 1, pushIn: 0, sfx: false, endLine: "Análise de beach tennis com IA", maxTotal: 45 },
};
export const isStyle = (s: unknown): s is StyleId => typeof s === "string" && s in STYLES;
export const isVoice = (s: unknown): s is VoiceId => s === "masculina" || s === "feminina" || s === "sem_voz";

/** Catálogo de frases (a mesma lista serve para gerar os áudios uma vez e para escolher a frase certa de cada trecho). */
export const PHRASES: Record<StyleId, Record<string, string>> = {
  narrador: {
    abertura: "Você não vai acreditar nessa jogada!",
    forte: "Olha essa jogada!", forte_defesa: "Olha essa defesa!", forte_smash: "Que smash!", forte_voleio: "Que voleio!", forte_saque: "Que saque!", forte_devolucao: "Que devolução!", forte_deslocamento: "Que velocidade!",
    tecnica: "Isso é técnica!", tatica: "Leitura de jogo!", evoluir: "Aqui dá para evoluir!",
    replay: "De novo, em câmera lenta!", fim: "Isso é beach tennis!",
  },
  cinematico: {
    abertura: "Beach tennis.",
    forte: "Cada detalhe importa.", forte_defesa: "Defender também é arte.", forte_smash: "Força e precisão.", forte_voleio: "Reflexo na rede.", forte_saque: "Tudo começa no saque.", forte_devolucao: "A resposta certa.", forte_deslocamento: "Movimento é tudo.",
    tecnica: "Técnica em movimento.", tatica: "Estratégia em campo.", evoluir: "Sempre dá para evoluir.",
    replay: "Veja de novo.", fim: "Cada ponto conta uma história.",
  },
  coach: {
    abertura: "Vamos ver o seu jogo.",
    forte: "Ponto forte aqui.", forte_defesa: "Boa defesa.", forte_smash: "Bom smash.", forte_voleio: "Bom voleio.", forte_saque: "Bom saque.", forte_devolucao: "Boa devolução.", forte_deslocamento: "Bom deslocamento.",
    tecnica: "Olhe a técnica neste ponto.", tatica: "Olhe a tática neste ponto.", evoluir: "Atenção aqui: dá para melhorar.",
    replay: "Veja de novo.", fim: "Treine, analise, evolua.",
  },
};

/** Chave da frase para um trecho: a específica da habilidade só em ponto forte; nos demais casos, a frase neutra do tipo. */
export function phraseKey(style: StyleId, m: Pick<Moment, "kind" | "skill">): string {
  const table = PHRASES[style];
  if (m.kind === "forte") { const k = `forte_${m.skill}`; return k in table ? k : "forte"; }
  return m.kind as Kind;
}

/** Quais trechos ganham replay em câmera lenta: os `n` pontos fortes (os primeiros da sequência, para o vídeo não ficar longo). */
export function replayIndexes(moments: Pick<Moment, "kind">[], n: number): number[] {
  const out: number[] = [];
  moments.forEach((m, i) => { if (m.kind === "forte" && out.length < n) out.push(i); });
  return out;
}

/** Janela do replay: em volta do segundo apontado pela análise. */
export const replayWindow = (m: Pick<Moment, "t" | "start" | "end">) => ({ start: Math.max(m.start, m.t - 0.7), end: Math.min(m.end, m.t + 1.3) });
