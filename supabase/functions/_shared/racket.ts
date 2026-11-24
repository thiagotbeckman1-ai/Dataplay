// Regras puras do módulo de raquete (sem dependências, testáveis fora do Deno).
export type Level = "iniciante" | "intermediario" | "avancado";
export type Shape = "redonda" | "gota" | "diamante";
export type Balance = "baixo" | "medio" | "alto";
export type WeightClass = "leve" | "medio" | "pesado";
export type RacketSpec = { shape: Shape; balance: Balance; weight_grams?: number | null };

export const SHAPES: Shape[] = ["redonda", "gota", "diamante"];
export const BALANCES: Balance[] = ["baixo", "medio", "alto"];
export const LEVELS: Level[] = ["iniciante", "intermediario", "avancado"];

/** Faixas aproximadas, usadas só para orientação geral. */
export function weightClass(g?: number | null): WeightClass | null {
  if (g == null || !Number.isFinite(g)) return null;
  return g < 330 ? "leve" : g <= 370 ? "medio" : "pesado";
}

export function rateRacket(level: Level | null, r: RacketSpec): { score: number | null; reasons: string[] } {
  if (!level) return { score: null, reasons: ["Informe seu nível de jogo no perfil para calcular a compatibilidade."] };
  const ini = level === "iniciante", av = level === "avancado", wc = weightClass(r.weight_grams);
  let n = 7;
  const reasons: string[] = [];
  const add = (d: number, why: string) => { n += d; reasons.push(why); };
  if (ini && r.balance === "alto") add(-2, "Equilíbrio alto exige mais do braço e tende a atrapalhar o controle de quem está começando.");
  if (ini && r.shape === "diamante") add(-1.5, "Formato diamante favorece potência, mas o ponto ideal é menor.");
  if (ini && r.shape === "redonda") add(1, "Formato redondo tem ponto ideal maior, bom para ganhar consistência.");
  if (ini && wc === "pesado") add(-1, "Peso mais alto pode dificultar o controle de quem está começando.");
  if (av && r.shape === "diamante") add(1, "Formato diamante combina com quem já controla bem a bola e busca potência.");
  if (!ini && r.shape === "gota") add(0.5, "Formato gota equilibra controle e potência.");
  if (r.balance === "baixo" && !av) add(0.5, "Equilíbrio baixo ajuda no controle da bola.");
  if (!reasons.length) reasons.push("Características equilibradas para o seu nível.");
  return { score: Math.round(Math.max(0, Math.min(10, n)) * 10) / 10, reasons };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const BAL_LABEL: Record<Balance, string> = { baixo: "baixo", medio: "médio", alto: "alto" };

/** Perfis de características recomendados quando não há catálogo verificado. */
export function targetProfiles(level: Level): { label: string; shape: Shape; balance: Balance; weight: WeightClass }[] {
  const t: Record<Level, [Shape, Balance, WeightClass][]> = {
    iniciante: [["redonda", "baixo", "leve"], ["redonda", "medio", "leve"], ["gota", "baixo", "medio"]],
    intermediario: [["gota", "medio", "medio"], ["redonda", "medio", "medio"], ["gota", "baixo", "medio"]],
    avancado: [["diamante", "alto", "medio"], ["gota", "alto", "medio"], ["diamante", "medio", "medio"]],
  };
  return t[level].map(([shape, balance, weight]) => ({ shape, balance, weight, label: `${cap(shape)} · equilíbrio ${BAL_LABEL[balance]} · peso ${weight}` }));
}

export type CatalogItem = { brand: string; model: string; shape: Shape; balance: Balance; weight_grams: number | null };

/** Modelos reais SOMENTE do catálogo verificado; ordenados pela mesma nota usada na avaliação. */
export function pickFromCatalog(catalog: CatalogItem[], level: Level, own?: { brand: string; model: string }, max = 3) {
  const same = (c: CatalogItem) => own && c.brand.toLowerCase() === own.brand.toLowerCase() && c.model.toLowerCase() === own.model.toLowerCase();
  return catalog.filter((c) => !same(c))
    .map((c) => ({ ...c, score: rateRacket(level, c).score ?? 0 }))
    .filter((c) => c.score >= 7).sort((a, b) => b.score - a.score).slice(0, max);
}

export function evaluateRacket(level: Level | null, r: RacketSpec & { brand: string; model: string }, catalog: CatalogItem[]) {
  const { score, reasons } = rateRacket(level, r);
  const catalogPicks = level ? pickFromCatalog(catalog, level, r) : [];
  const alternatives = catalogPicks.length
    ? catalogPicks.map((c) => ({ kind: "catalog" as const, brand: c.brand, model: c.model, shape: c.shape, balance: c.balance, weight_grams: c.weight_grams, score: c.score }))
    : level ? targetProfiles(level).map((p) => ({ kind: "profile" as const, label: p.label })) : [];
  return { score, reasons, alternatives, level_used: level };
}

export function validateRacketInput(i: any): { ok: true; value: { brand: string; model: string; weight_grams: number | null; shape: Shape; balance: Balance } } | { ok: false; error: string } {
  const brand = typeof i?.brand === "string" ? i.brand.trim() : "";
  const model = typeof i?.model === "string" ? i.model.trim() : "";
  if (brand.length < 1 || brand.length > 60 || model.length < 1 || model.length > 60) return { ok: false, error: "invalid_racket" };
  if (!SHAPES.includes(i?.shape) || !BALANCES.includes(i?.balance)) return { ok: false, error: "invalid_racket" };
  let weight: number | null = null;
  if (i?.weight_grams !== null && i?.weight_grams !== undefined && i?.weight_grams !== "") {
    weight = Number(i.weight_grams);
    if (!Number.isFinite(weight) || weight < 200 || weight > 500) return { ok: false, error: "invalid_racket" };
  }
  return { ok: true, value: { brand, model, weight_grams: weight, shape: i.shape, balance: i.balance } };
}

/** Normaliza a saída da IA: valores fora do esperado viram null; confiança padrão é "baixa". */
export function parseIdentification(raw: any) {
  const str = (x: unknown, n: number) => (typeof x === "string" && x.trim() ? x.trim().slice(0, n) : null);
  const w = Number(raw?.weight_grams);
  return {
    brand: str(raw?.brand, 60), model: str(raw?.model, 60),
    shape: SHAPES.includes(raw?.shape) ? (raw.shape as Shape) : null,
    balance: BALANCES.includes(raw?.balance) ? (raw.balance as Balance) : null,
    weight_grams: Number.isFinite(w) && w >= 200 && w <= 500 ? Math.round(w) : null,
    confidence: ["alta", "media", "baixa"].includes(raw?.confidence) ? (raw.confidence as string) : "baixa",
    evidence: str(raw?.evidence, 300),
  };
}

/** Valida a busca web: a fonte precisa ser https E ter sido de fato recuperada pela busca; senão, descarta tudo. */
export function parseLookup(raw: any, retrievedUrls: string[]) {
  const none = { found: false as const };
  const url = typeof raw?.source_url === "string" ? raw.source_url.trim() : "";
  let https = false;
  try { https = new URL(url).protocol === "https:"; } catch { /* url inválida */ }
  if (!raw?.found || !https || !retrievedUrls.includes(url)) return none;
  const w = Number(raw.weight_grams);
  const specs = {
    shape: SHAPES.includes(raw.shape) ? (raw.shape as Shape) : null,
    balance: BALANCES.includes(raw.balance) ? (raw.balance as Balance) : null,
    weight_grams: Number.isFinite(w) && w >= 200 && w <= 500 ? Math.round(w) : null,
  };
  if (!specs.shape && !specs.balance && !specs.weight_grams) return none;
  return { found: true as const, specs, source: { url, name: typeof raw.source_name === "string" ? raw.source_name.slice(0, 80) : null } };
}
