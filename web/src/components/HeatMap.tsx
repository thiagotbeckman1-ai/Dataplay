import { useId } from "react";

export type HeatData = { cols: number; rows: number; cell_m: number; seconds: number[][] };

// Rampa de calor: pouco tempo (violeta/âmbar claro) -> muito tempo (rosa forte -> branco quente no pico).
const STOPS: [number, number[]][] = [[0, [250, 204, 21]], [0.35, [249, 115, 22]], [0.7, [239, 35, 60]], [0.9, [217, 70, 239]], [1, [255, 255, 255]]];
const ramp = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  for (let i = 1; i < STOPS.length; i++) {
    if (x <= STOPS[i][0]) {
      const [t0, a] = STOPS[i - 1], [t1, b] = STOPS[i], f = (x - t0) / (t1 - t0);
      return `rgb(${a.map((v, k) => Math.round(v + (b[k] - v) * f)).join(",")})`;
    }
  }
  return `rgb(${STOPS[STOPS.length - 1][1].join(",")})`;
};

/** Mapa de calor da quadra (16 x 8 m) visto de cima; a câmera fica embaixo. Suavizado só na exibição. */
export default function HeatMap({ data }: { data: HeatData }) {
  const uid = useId().replace(/:/g, "");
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
  const mid = rows / 2, PAD = 3.4;
  const label = { fontSize: 0.58, letterSpacing: 0.06, fontWeight: 700 } as const;
  return (
    <figure style={{ margin: 0, display: "grid", gap: 8, justifyItems: "center" }}>
      <svg viewBox={`${-PAD} -1.8 ${cols + PAD * 2} ${rows + 3.6}`} role="img" aria-label="Mapa de calor da quadra: onde o jogador passou mais tempo" style={{ width: "100%", maxWidth: 330 }}>
        <defs>
          <linearGradient id={`${uid}c`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#24406b" /><stop offset="1" stopColor="#1a2c4d" /></linearGradient>
          <clipPath id={`${uid}k`}><rect x={0} y={0} width={cols} height={rows} rx={0.35} /></clipPath>
          <filter id={`${uid}b`} x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation={0.26} /></filter>
          <pattern id={`${uid}n`} width={0.4} height={0.4} patternUnits="userSpaceOnUse"><path d="M0 0L0.4 0.4M0.4 0L0 0.4" stroke="#fff" strokeOpacity={0.55} strokeWidth={0.05} /></pattern>
          <linearGradient id={`${uid}l`} x1="0" x2="1">{[0, 0.35, 0.7, 0.9, 1].map((o) => <stop key={o} offset={o} stopColor={ramp(o)} />)}</linearGradient>
        </defs>
        <rect x={-0.25} y={-0.25} width={cols + 0.5} height={rows + 0.5} rx={0.6} fill="#0f1a30" />
        <rect x={0} y={0} width={cols} height={rows} rx={0.35} fill={`url(#${uid}c)`} />
        <g clipPath={`url(#${uid}k)`}>
          <g filter={`url(#${uid}b)`}>
            {sm.map((row, r) => row.map((v, c) => v / max > 0.08 && (
              <rect key={`${r}-${c}`} x={c - 0.05} y={rows - 1 - r - 0.05} width={1.1} height={1.1} fill={ramp(v / max)} opacity={Math.min(1, 0.55 + 0.6 * Math.pow(v / max, 0.7))} />
            )))}
          </g>
        </g>
        <rect x={0} y={0} width={cols} height={rows} rx={0.35} fill="none" stroke="#fff" strokeOpacity={0.85} strokeWidth={0.12} />
        <rect x={-0.35} y={mid - 0.22} width={cols + 0.7} height={0.44} fill={`url(#${uid}n)`} stroke="#fff" strokeWidth={0.07} strokeOpacity={0.9} />
        <rect x={-0.35} y={mid - 0.22} width={cols + 0.7} height={0.06} fill="#fff" />
        <circle cx={-0.35} cy={mid} r={0.2} fill="#fff" /><circle cx={cols + 0.35} cy={mid} r={0.2} fill="#fff" />
        <text x={cols + 0.8} y={mid + 0.22} {...label} textAnchor="start" style={{ fill: "var(--ink)" }}>REDE</text>
        <text x={cols / 2} y={-0.7} {...label} textAnchor="middle" style={{ fill: "var(--muted)" }}>FUNDO DO LADO OPOSTO</text>
        <text x={cols / 2} y={rows + 1.2} {...label} textAnchor="middle" style={{ fill: "var(--muted)" }}>CÂMERA</text>
      </svg>
      <figcaption style={{ display: "grid", gap: 2, width: "min(100%, 260px)", fontSize: 12 }} className="mu">
        <span style={{ height: 8, borderRadius: 4, background: `linear-gradient(90deg, ${[0, 0.35, 0.7, 0.9, 1].map((o) => ramp(o)).join(",")})` }} aria-hidden="true" />
        <span style={{ display: "flex", justifyContent: "space-between" }}><span>menos tempo</span><span>mais tempo</span></span>
      </figcaption>
    </figure>
  );
}
