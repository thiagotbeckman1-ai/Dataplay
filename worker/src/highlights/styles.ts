// Estilos dos vídeos para redes sociais. Módulo PURO (testável): decide efeitos e frases de narração por estilo.
import type { Kind, Moment } from "./moments.ts";

export type StyleId = "narrador" | "cinematico" | "coach";
export type VoiceId = "atlas" | "orion" | "helios" | "dinamico" | "sem_voz";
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
export const isVoice = (s: unknown): s is VoiceId => s === "atlas" || s === "orion" || s === "helios" || s === "dinamico" || s === "sem_voz";

/** Frases gravadas por voz. Arquivos: worker/assets/voices/<voz>/<chave>.mp3 */
const BASIC: Record<string, string> = {
  abertura: "Você não vai acreditar nessa jogada.",
  forte_defesa: "Olha essa defesa. Que reflexo.",
  forte_smash: "Que smash. Isso é beach tennis.",
  fim: "Quem joga beach tennis sabe o quanto isso é difícil.",
};
const DINAMICO: Record<string, string> = {
  abertura: "Você não vai acreditar nessa jogada!",
  rally: "Olha essa troca! Que reflexo na defesa. A bola volta... e vem o ataque!",
  reacao: "Ponto confirmado. E agora, olha de novo.",
  replay: "A preparação, a pancada e a bola no chão!",
  camera_lenta: "Que ponto absurdo!",
  precisao: "Repara no reflexo e na precisão.",
  fim: "Quem joga beach tennis sabe o quanto isso é difícil!",
};
export const PHRASES: Record<Exclude<VoiceId, "sem_voz">, Record<string, string>> = { atlas: BASIC, orion: BASIC, helios: BASIC, dinamico: DINAMICO };
export const phrasesOf = (v: VoiceId) => (v === "sem_voz" ? {} : PHRASES[v]);

/**
 * Frase de um trecho. Só em ponto forte apontado pela análise (nunca elogia o que não foi apontado como forte).
 * `clipSec`: duração do trecho; frases longas só entram se couberem.
 */
export function phraseKey(voice: VoiceId, m: Pick<Moment, "kind" | "skill">, clipSec = 4.5): string | null {
  if (m.kind !== "forte" || voice === "sem_voz") return null;
  if (voice === "dinamico") {
    if (m.skill === "defesa") return clipSec >= 6.8 ? "rally" : "precisao";
    if (m.skill === "voleio") return "precisao";
    return null;
  }
  const k = `forte_${m.skill}`;
  return k in PHRASES[voice] ? k : null;
}
/** Frase dita sobre o replay em câmera lenta (só a voz Dinâmica tem). */
export function replayKey(voice: VoiceId, m: Pick<Moment, "skill">): string | null {
  return voice === "dinamico" ? (m.skill === "smash" ? "replay" : "camera_lenta") : null;
}
/** Frase que anuncia o replay, dita no fim do trecho original (só a voz Dinâmica tem). */
export const reactionKey = (voice: VoiceId): string | null => (voice === "dinamico" ? "reacao" : null);

/** Quais trechos ganham replay em câmera lenta: os `n` pontos fortes (os primeiros da sequência, para o vídeo não ficar longo). */
export function replayIndexes(moments: Pick<Moment, "kind">[], n: number): number[] {
  const out: number[] = [];
  moments.forEach((m, i) => { if (m.kind === "forte" && out.length < n) out.push(i); });
  return out;
}

/** Janela do replay: em volta do segundo apontado pela análise. */
/** Janela do replay em volta do lance, sempre dentro do trecho. O trecho pode ter sido empurrado para depois do lance
 * (para não repetir o anterior); sem isso o replay ficava com duração negativa e o ffmpeg falhava. */
export const replayWindow = (m: Pick<Moment, "t" | "start" | "end">) => {
  const c = Math.min(Math.max(m.t, m.start), m.end);
  let start = Math.max(m.start, c - 0.7), end = Math.min(m.end, c + 1.3);
  if (end - start < 1.5) { start = Math.max(m.start, Math.min(start, m.end - 2)); end = Math.min(m.end, Math.max(end, start + 2)); }
  return { start, end };
};
