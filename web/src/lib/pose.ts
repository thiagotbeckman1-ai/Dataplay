// Técnica do corpo: lances com o esqueleto detectado. Avaliações simples e explicadas, só com o que foi medido.
import type { Check } from "./report";

export type PoseMoment = {
  t: number; skill: string; label: string; frames: number;
  knee_flex_deg: number | null; arm_ext_deg: number | null; contact_above_head: boolean | null; image: string | null;
};
export const SKILL_NAME: Record<string, string> = { saque: "Saque", smash: "Smash", voleio: "Voleio", devolucao: "Devolução", defesa: "Defesa" };
export const mmss = (n: number) => `${Math.floor(n / 60)}:${String(Math.round(n % 60)).padStart(2, "0")}`;

export function poseMoments(metric: { status?: string; data?: unknown } | undefined): PoseMoment[] {
  if (metric?.status !== "calculated") return [];
  const m = (metric.data as { moments?: unknown } | undefined)?.moments;
  return Array.isArray(m) ? (m as PoseMoment[]).filter((x) => x && typeof x.t === "number") : [];
}

// Referências gerais de técnica (estimativas a partir de uma câmera; servem para orientar, não para dar nota).
export const ARM_EXT_OK = 155;  // graus no cotovelo no ponto mais alto (180 = totalmente estendido)
export const KNEE_FLEX_OK = 20; // graus de flexão no lance (0 = perna esticada)

export function poseChecks(m: PoseMoment): Check[] {
  const out: Check[] = [];
  const golpe = SKILL_NAME[m.skill]?.toLowerCase() ?? "golpe";
  if (m.arm_ext_deg !== null) {
    out.push(m.arm_ext_deg >= ARM_EXT_OK
      ? { ok: true, title: `Braço estendido no ${golpe}`, detail: `Cotovelo a cerca de ${m.arm_ext_deg}° no ponto mais alto: você alcança a bola no alto.` }
      : { ok: false, title: `Braço dobrado no ${golpe}`, detail: `Cotovelo a cerca de ${m.arm_ext_deg}° no ponto mais alto. Estender mais o braço eleva o ponto de contato e dá ângulo e potência.` });
  }
  if (m.contact_above_head === false) out.push({ ok: false, title: "Contato abaixo da cabeça", detail: `No ${golpe}, a mão mais alta não passou da altura da cabeça. Procure bater na bola acima e à frente do corpo.` });
  if (m.knee_flex_deg !== null) {
    out.push(m.knee_flex_deg >= KNEE_FLEX_OK
      ? { ok: true, title: "Joelhos flexionados", detail: `Flexão de cerca de ${m.knee_flex_deg}° no lance: base baixa ajuda no equilíbrio e no impulso.` }
      : { ok: false, title: "Pernas muito esticadas", detail: `Flexão de só ${m.knee_flex_deg}° no lance. Dobrar mais os joelhos dá equilíbrio e impulso, principalmente na areia.` });
  }
  return out;
}
