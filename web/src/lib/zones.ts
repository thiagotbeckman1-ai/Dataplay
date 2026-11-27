// Zonas da quadra a partir do mapa de calor (posições medidas). Tudo em % do tempo na sua metade da quadra, somando 100.
export type HeatGrid = { cols: number; rows: number; cell_m?: number; seconds: number[][] };
export type Zones = {
  seconds: number;
  half: "perto" | "longe"; // metade em que você ficou mais tempo (perto ou longe da câmera)
  depth: { rede: number; meio: number; fundo: number };
  lateral: { esquerda: number; centro: number; direita: number };
};

/** Arredonda em inteiros que somam exatamente 100 (maior resto). */
export function toPercents(values: number[]): number[] {
  const total = values.reduce((a, b) => a + b, 0);
  if (!(total > 0)) return values.map(() => 0);
  const raw = values.map((v) => (v / total) * 100), base = raw.map(Math.floor);
  let left = 100 - base.reduce((a, b) => a + b, 0);
  raw.map((r, i) => [r - base[i], i] as const).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { base[i]++; left--; } });
  return base;
}

/** rede/meio/fundo pela distância até a rede (até 37,5% e 62,5% do comprimento da metade); esquerda/centro/direita por terços da largura (como vistos na tela). */
export function zoneShares(d: HeatGrid | null | undefined): Zones | null {
  if (!d || !Array.isArray(d.seconds) || d.rows < 2 || d.cols < 1) return null;
  const half = d.rows / 2;
  let near = 0, far = 0;
  d.seconds.forEach((row, r) => row.forEach((v) => { if (v > 0) (r < half ? (near += v) : (far += v)); }));
  const total = near + far;
  if (!(total > 0)) return null;
  const side: Zones["half"] = near >= far ? "perto" : "longe";
  const dep = [0, 0, 0], lat = [0, 0, 0];
  d.seconds.forEach((row, r) => {
    if ((r < half) !== (side === "perto")) return; // só a sua metade; o resto é ruído de medição
    const dist = side === "perto" ? half - (r + 0.5) : r + 0.5 - half; // metros (em células) até a rede
    const di = dist / half < 0.375 ? 0 : dist / half < 0.625 ? 1 : 2;
    row.forEach((v, c) => {
      if (!(v > 0)) return;
      dep[di] += v;
      const x = (c + 0.5) / d.cols;
      lat[x < 0.375 ? 0 : x < 0.625 ? 1 : 2] += v;
    });
  });
  const [rede, meio, fundo] = toPercents(dep), [esquerda, centro, direita] = toPercents(lat);
  return { seconds: Math.round(dep.reduce((a, b) => a + b, 0)), half: side, depth: { rede, meio, fundo }, lateral: { esquerda, centro, direita } };
}

/** Soma vários mapas de mesma dimensão. */
export function sumGrids(list: HeatGrid[]): HeatGrid | null {
  if (!list.length) return null;
  const b = list[0], use = list.filter((g) => g.cols === b.cols && g.rows === b.rows);
  return { ...b, seconds: b.seconds.map((row, r) => row.map((_, c) => use.reduce((a, g) => a + (g.seconds[r]?.[c] ?? 0), 0))) };
}
