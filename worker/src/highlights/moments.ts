// Escolha dos trechos do vídeo de melhores momentos. Módulo PURO (testável): usa só os segundos que a análise já apontou.
export const SKILL_LABEL: Record<string, string> = {
  saque: "Saque", devolucao: "Devolução", voleio: "Voleio", smash: "Smash", defesa: "Defesa",
  posicionamento: "Posicionamento", deslocamento: "Deslocamento", outros: "Lance",
};
type Finding = { text?: string; skill?: string; confidence?: string; evidence_timestamps?: number[] };
export type Kind = "forte" | "evoluir" | "tecnica" | "tatica";
export type Moment = { t: number; start: number; end: number; kind: Kind; skill: string; label: string; caption: string };
export type PickOpts = { max?: number; pre?: number; post?: number; maxTotal?: number };

const CONF: Record<string, number> = { alta: 3, media: 2, baixa: 1 };
const KIND_LABEL: Record<Kind, string> = { forte: "Ponto forte", evoluir: "Para evoluir", tecnica: "Técnica", tatica: "Tática" };
export const mmss = (n: number) => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, "0")}`;

/** Resume o texto em até `max` caracteres, cortando em palavra inteira. */
export function shorten(s: string, max = 110): string {
  const t = s.replace(/\s*\(quadros? [^)]*\)/gi, "").replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  return cut.slice(0, Math.max(cut.lastIndexOf(" "), 40)).replace(/[,;:.\s-]+$/, "") + "…";
}

/** Quebra o texto em linhas de até `width` caracteres (para o drawtext do ffmpeg, via arquivo de texto). */
export function wrapLines(s: string, width = 30): string {
  const out: string[] = []; let line = "";
  for (const w of s.split(" ")) {
    if (line && (line + " " + w).length > width) { out.push(line); line = w; } else line = line ? line + " " + w : w;
  }
  if (line) out.push(line);
  return out.join("\n");
}

type Res = { strengths?: unknown; improvement_areas?: unknown; technical_findings?: unknown; tactical_findings?: unknown };
/**
 * Escolhe até `max` momentos pelos segundos que a análise apontou. Prioridade: pontos fortes, técnica, tática e, no máximo, 1 oportunidade.
 * Trechos vizinhos não se sobrepõem: cada um começa onde o anterior termina (vídeos curtos viram uma sequência contínua com legendas diferentes).
 */
export function pickMoments(res: Res, duration: number, o: PickOpts = {}): Moment[] {
  const max = o.max ?? 6, pre = o.pre ?? 1.5, post = o.post ?? 3, maxTotal = o.maxTotal ?? 45;
  const cands: (Moment & { rank: number })[] = [];
  const add = (list: unknown, kind: Kind, base: number) => {
    for (const f of Array.isArray(list) ? (list as Finding[]) : []) {
      const ts = (f?.evidence_timestamps ?? []).filter((x) => Number.isFinite(x) && x >= 0 && x <= duration);
      if (!ts.length || !f.text) continue;
      const t = ts[0], skill = f.skill && f.skill in SKILL_LABEL ? f.skill : "outros";
      const mentionsFrame = /\bquadros?\s+\d/i.test(f.text) ? -2 : 0; // "no quadro 5" não faz sentido em vídeo social
      const caption = shorten(f.text);
      cands.push({ t, start: Math.max(0, t - pre), end: Math.min(duration, t + post), kind, skill, label: `${KIND_LABEL[kind]}${skill !== "outros" ? ` · ${SKILL_LABEL[skill]}` : ""} · ${mmss(t)}`, caption, rank: base + mentionsFrame + (CONF[f.confidence ?? "baixa"] ?? 1) });
    }
  };
  add(res.strengths, "forte", 10);
  add(res.technical_findings, "tecnica", 6);
  add(res.tactical_findings, "tatica", 5);
  add(res.improvement_areas, "evoluir", 0);
  cands.sort((a, b) => b.rank - a.rank || a.t - b.t);
  const chosen: typeof cands = [];
  let evolve = 0;
  for (const c of cands) {
    if (chosen.length >= max) break;
    if (c.kind === "evoluir" && evolve >= 1) continue;
    if (chosen.some((x) => Math.abs(x.t - c.t) < 1.5)) continue; // mesmo instante
    chosen.push(c); if (c.kind === "evoluir") evolve++;
  }
  chosen.sort((a, b) => a.t - b.t);
  const out: Moment[] = [];
  let prevEnd = 0, total = 0;
  for (const { rank: _r, ...m } of chosen) {
    const start = Math.max(m.start, prevEnd), end = Math.min(duration, Math.max(m.end, start + 2.5));
    if (end - start < 2 || total + (end - start) > maxTotal) continue;
    out.push({ ...m, start, end }); prevEnd = end; total += end - start;
  }
  return out;
}
