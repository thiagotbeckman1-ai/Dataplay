export type HeatData = { cols: number; rows: number; cell_m: number; seconds: number[][] };

const A = [245, 158, 11], B = [225, 29, 72]; // âmbar -> rosa (mesmas cores da marca)
const mix = (t: number) => `rgb(${A.map((a, i) => Math.round(a + (B[i] - a) * t)).join(",")})`;

/** Mapa de calor da quadra (16 x 8 m) visto de cima; a câmera fica embaixo. Suavizado 3x3 só na exibição. */
export default function HeatMap({ data }: { data: HeatData }) {
  const { cols, rows, seconds } = data;
  const k = [1, 2, 1];
  const sm = seconds.map((row, r) => row.map((_, c) => {
    let s = 0, w = 0;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const rr = r + dr, cc = c + dc;
      if (rr < 0 || rr >= rows || cc < 0 || cc >= cols) continue;
      const wt = k[dr + 1] * k[dc + 1]; s += seconds[rr][cc] * wt; w += wt;
    }
    return s / w;
  }));
  const max = Math.max(0.0001, ...sm.flat());
  return (
    <svg viewBox={`-1 -2 ${cols + 2} ${rows + 4}`} role="img" aria-label="Mapa de calor da quadra: onde o jogador passou mais tempo" style={{ width: "100%", maxWidth: 280, alignSelf: "center" }}>
      <rect x={0} y={0} width={cols} height={rows} rx={0.3} fill="#2a3347" />
      {sm.map((row, r) => row.map((v, c) => v > 0.01 && (
        <rect key={`${r}-${c}`} x={c} y={rows - 1 - r} width={1.02} height={1.02} fill={mix(v / max)} opacity={0.18 + 0.78 * Math.pow(v / max, 0.7)} />
      )))}
      <rect x={0} y={0} width={cols} height={rows} fill="none" style={{ stroke: "var(--muted)" }} strokeWidth={0.15} />
      <line x1={-0.6} x2={cols + 0.6} y1={rows / 2} y2={rows / 2} style={{ stroke: "var(--ink)" }} strokeWidth={0.25} strokeDasharray="0.6 0.4" />
      <text x={cols / 2} y={-0.7} fontSize={0.9} style={{ fill: "var(--muted)" }} textAnchor="middle">fundo (lado oposto)</text>
      <text x={cols + 0.5} y={rows / 2 - 0.4} fontSize={0.9} style={{ fill: "var(--ink)" }} textAnchor="end">rede</text>
      <text x={cols / 2} y={rows + 1.5} fontSize={0.9} style={{ fill: "var(--muted)" }} textAnchor="middle">câmera</text>
    </svg>
  );
}
