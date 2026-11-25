// Escolha dos trechos do vídeo de melhores momentos. Módulo PURO (testável): usa só os segundos que a análise já apontou.
export const SKILL_LABEL: Record<string, string> = {
  saque: "Saque", devolucao: "Devolução", voleio: "Voleio", smash: "Smash", defesa: "Defesa",
  posicionamento: "Posicionamento", deslocamento: "Deslocamento", outros: "Lance",
};
type Finding = { text?: string; skill?: string; confidence?: string; evidence_timestamps?: number[] };
export type Moment = { t: number; start: number; end: number; kind: "forte" | "evoluir"; skill: string; label: string; caption: string };
export type PickOpts = { max?: number; pre?: number; post?: number; maxTotal?: number };

const CONF: Record<string, number> = { alta: 3, media: 2, baixa: 1 };
export const mmss = (n: number) => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, "0")}`;

/** Resume o texto em até `max` caracteres, cortando em palavra inteira. */
export function shorten(s: string, max = 110): string {
  const t = s.replace(/\s+/g, " ").trim();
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

/** Prioriza pontos fortes (para compartilhar), completa com 1 oportunidade; sem trechos sobrepostos; ordem cronológica. */
export function pickMoments(res: { strengths?: unknown; improvement_areas?: unknown }, duration: number, o: PickOpts = {}): Moment[] {
  const max = o.max ?? 5, pre = o.pre ?? 2, post = o.post ?? 4, maxTotal = o.maxTotal ?? 40;
  const cands: (Moment & { rank: number })[] = [];
  const add = (list: unknown, kind: Moment["kind"], base: number) => {
    for (const f of Array.isArray(list) ? (list as Finding[]) : []) {
      const ts = (f?.evidence_timestamps ?? []).filter((x) => Number.isFinite(x) && x >= 0 && x <= duration);
      if (!ts.length || !f.text) continue;
      const t = ts[0], skill = f.skill && f.skill in SKILL_LABEL ? f.skill : "outros";
      const start = Math.max(0, t - pre), end = Math.min(duration, t + post);
      if (end - start < 2) continue;
      cands.push({ t, start, end, kind, skill, label: `${kind === "forte" ? "Ponto forte" : "Para evoluir"} · ${SKILL_LABEL[skill]} · ${mmss(t)}`, caption: shorten(f.text), rank: base + (CONF[f.confidence ?? "baixa"] ?? 1) });
    }
  };
  add(res.strengths, "forte", 10);
  add(res.improvement_areas, "evoluir", 0);
  cands.sort((a, b) => b.rank - a.rank || a.t - b.t);
  const chosen: typeof cands = [];
  let total = 0, evolve = 0;
  for (const c of cands) {
    if (chosen.length >= max) break;
    if (c.kind === "evoluir" && evolve >= 1) continue;
    if (chosen.some((x) => c.start < x.end + 1 && c.end > x.start - 1)) continue; // sem sobreposição
    if (total + (c.end - c.start) > maxTotal) continue;
    chosen.push(c); total += c.end - c.start; if (c.kind === "evoluir") evolve++;
  }
  return chosen.sort((a, b) => a.start - b.start).map(({ rank: _r, ...m }) => m);
}
