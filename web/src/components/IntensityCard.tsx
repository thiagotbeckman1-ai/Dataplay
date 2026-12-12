import { useState } from "react";
import { peakIndex, reportChecks } from "../lib/report";

type Metric = { status: "calculated" | "unavailable"; value?: string | number; data?: unknown; reason?: string; label?: string };
const mmss = (n: number) => `${Math.floor(n / 60)}:${String(Math.round(n % 60)).padStart(2, "0")}`;
const br = (v: number, d = 1) => v.toFixed(d).replace(".", ",");

const W = 320, H = 120, PAD_L = 4, PAD_B = 18, PAD_T = 18;

/** Curva de intensidade (velocidade média por janela) com toque/hover para ver cada janela. */
function Curve({ bucket, speeds }: { bucket: number; speeds: (number | null)[] }) {
  const [sel, setSel] = useState<number | null>(null);
  const max = Math.max(0.5, ...speeds.map((v) => v ?? 0));
  const n = speeds.length, slot = (W - PAD_L) / n, bw = Math.max(2, slot - 2); // 2px de folga entre barras
  const plotH = H - PAD_B - PAD_T;
  const peak = peakIndex(speeds);
  const shown = sel ?? peak;
  const label = (i: number) => speeds[i] === null
    ? `${mmss(i * bucket)}–${mmss((i + 1) * bucket)}: jogador pouco visível`
    : `${mmss(i * bucket)}–${mmss((i + 1) * bucket)}: ${br(speeds[i] as number, 2)} m/s${i === peak ? " (pico)" : ""}`;
  return (
    <div style={{ display: "grid", gap: 4 }}>
      <span style={{ fontSize: 14, minHeight: 20 }} aria-live="polite">{shown >= 0 ? label(shown) : ""}</span>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Velocidade média a cada ${bucket} segundos. Pico de ${peak >= 0 ? br(speeds[peak] as number, 2) : "–"} m/s.`} onMouseLeave={() => setSel(null)}>
        <line x1={PAD_L} x2={W} y1={PAD_T} y2={PAD_T} stroke="var(--line)" strokeDasharray="3 3" />
        <text x={W} y={PAD_T - 5} textAnchor="end" fontSize="10" fill="var(--muted)">{br(max, 1)} m/s</text>
        <line x1={PAD_L} x2={W} y1={H - PAD_B} y2={H - PAD_B} stroke="var(--line)" />
        {speeds.map((v, i) => {
          const x = PAD_L + i * slot + (slot - bw) / 2;
          const h = v === null ? 0 : Math.max(2, (v / max) * plotH);
          const y = H - PAD_B - h;
          const on = i === shown;
          return (
            <g key={i}>
              {v === null
                ? <line x1={x} x2={x + bw} y1={H - PAD_B - 1} y2={H - PAD_B - 1} stroke="var(--muted)" strokeDasharray="2 2" />
                : <path d={`M${x},${H - PAD_B} V${y + Math.min(4, h)} Q${x},${y} ${x + Math.min(4, bw / 2)},${y} H${x + bw - Math.min(4, bw / 2)} Q${x + bw},${y} ${x + bw},${y + Math.min(4, h)} V${H - PAD_B} Z`}
                    fill={on ? "var(--brand2)" : "var(--brand)"} opacity={sel === null || on ? 1 : 0.55} />}
              {/* área de toque maior que a barra */}
              <rect x={PAD_L + i * slot} y={0} width={slot} height={H} fill="transparent" onMouseEnter={() => setSel(i)} onClick={() => setSel(i)}><title>{label(i)}</title></rect>
            </g>
          );
        })}
        <text x={PAD_L} y={H - 4} fontSize="10" fill="var(--muted)">0:00</text>
        <text x={W} y={H - 4} textAnchor="end" fontSize="10" fill="var(--muted)">{mmss(n * bucket)}</text>
      </svg>
    </div>
  );
}

/** Intensidade, queda de rendimento, volta à base e checklist bom/atenção — tudo medido pelo rastreamento. */
export default function IntensityCard({ metrics }: { metrics: Record<string, Metric> }) {
  const tl = metrics.intensity_timeline;
  const d = tl?.status === "calculated" ? (tl.data as { bucket_s: number; speeds: (number | null)[] } | undefined) : undefined;
  const checks = reportChecks(metrics);
  if (!d?.speeds?.length && !checks.length) return null;
  const drop = metrics.performance_drop, rec = metrics.recovery_time, hi = metrics.high_intensity_share;
  const dropPct = drop?.status === "calculated" ? (drop.data as { pct: number }).pct : null;
  const recS = rec?.status === "calculated" ? (rec.data as { median_s: number }).median_s : null;
  const hiPct = hi?.status === "calculated" ? (hi.data as { pct: number }).pct : null;
  return (
    <section className="card">
      <h2>Intensidade e ritmo</h2>
      {d?.speeds?.length ? <Curve bucket={d.bucket_s} speeds={d.speeds} /> : null}
      <div className="kpis">
        {dropPct !== null && <div className="kpi"><b>{dropPct > 0 ? "−" : dropPct < 0 ? "+" : ""}{Math.abs(dropPct)}%</b><span>velocidade no fim x início</span></div>}
        {recS !== null && <div className="kpi"><b>{br(recS)} s</b><span>volta à posição base após arrancada</span></div>}
        {hiPct !== null && <div className="kpi"><b>{hiPct}%</b><span>do tempo em deslocamento forte (≥ 2 m/s)</span></div>}
      </div>
      {checks.length > 0 && (
        <ul className="checks">
          {checks.map((c, i) => (
            <li key={i} className={c.ok ? "good" : "warn"}>
              <span className="tag">{c.ok ? "✓ Bom" : "! Atenção"}</span>
              <b>{c.title}</b>
              <span className="mu">{c.detail}</span>
            </li>
          ))}
        </ul>
      )}
      <span className="mu" style={{ fontSize: 13 }}>
        Medido pelo rastreamento do jogador marcado, só nos trechos em que ele aparece. Toque numa barra para ver o valor.
        {drop?.status === "unavailable" ? ` Variação de velocidade: ${drop.reason}` : ""}
      </span>
    </section>
  );
}
