// Estilos dos vídeos para redes sociais. Módulo PURO (testável): decide efeitos e frases de narração por estilo.
import type { Kind, Moment } from "./moments.ts";

export type StyleId = "narrador" | "cinematico" | "coach";
export type VoiceId = "atlas" | "orion" | "helios" | "sem_voz";
export type StyleCfg = {
  replays: number;           // quantos replays em câmera lenta (nos melhores pontos fortes)
  slow: number;              // velocidade do replay (0.5 = metade)
  pushIn: number;            // zoom lento (0 = sem zoom); 0.08 = 8%
  sfx: boolean;              // swoosh/impacto sintetizados
  maxTotal: number;          // duração máxima dos trechos (s), sem contar replays e encerramento
};
export const HOOK = "VOCÊ NÃO VAI ACREDITAR NESSA JOGADA!";
export const END_LINE = "QUEM JOGA BEACH TENNIS SABE O QUANTO ISSO É DIFÍCIL!";

export const STYLES: Record<StyleId, StyleCfg> = {
  narrador: { replays: 2, slow: 0.5, pushIn: 0.08, sfx: true, maxTotal: 32 },
  cinematico: { replays: 2, slow: 0.4, pushIn: 0.1, sfx: true, maxTotal: 32 },
  coach: { replays: 0, slow: 1, pushIn: 0, sfx: false, maxTotal: 45 },
};
export const isStyle = (s: unknown): s is StyleId => typeof s === "string" && s in STYLES;
export const isVoice = (s: unknown): s is VoiceId => s === "atlas" || s === "orion" || s === "helios" || s === "sem_voz";

/** Frases gravadas (iguais nas três vozes). Arquivos: worker/assets/voices/<voz>/<chave>.mp3 */
export const PHRASES: Record<string, string> = {
  abertura: "Você não vai acreditar nessa jogada.",
  forte_defesa: "Olha essa defesa. Que reflexo.",
  forte_smash: "Que smash. Isso é beach tennis.",
  fim: "Quem joga beach tennis sabe o quanto isso é difícil.",
};

/** Frase de um trecho: só em ponto forte de defesa ou smash (nunca elogia o que a análise não apontou como ponto forte). */
export function phraseKey(m: Pick<Moment, "kind" | "skill">): string | null {
  if (m.kind !== "forte") return null;
  const k = `forte_${m.skill}`;
  return k in PHRASES ? k : null;
}

/** Quais trechos ganham replay em câmera lenta: os `n` pontos fortes (os primeiros da sequência, para o vídeo não ficar longo). */
export function replayIndexes(moments: Pick<Moment, "kind">[], n: number): number[] {
  const out: number[] = [];
  moments.forEach((m, i) => { if (m.kind === "forte" && out.length < n) out.push(i); });
  return out;
}

/** Janela do replay: em volta do segundo apontado pela análise. */
export const replayWindow = (m: Pick<Moment, "t" | "start" | "end">) => ({ start: Math.max(m.start, m.t - 0.7), end: Math.min(m.end, m.t + 1.3) });
