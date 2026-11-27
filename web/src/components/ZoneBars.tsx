import { zoneShares, type HeatGrid } from "../lib/zones";

const Row = ({ label, pct }: { label: string; pct: number }) => (
  <div style={{ display: "grid", gridTemplateColumns: "minmax(0,92px) 1fr 38px", alignItems: "center", gap: 8, fontSize: 14 }}>
    <span>{label}</span><div className="bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></div><b style={{ textAlign: "right" }}>{pct}%</b>
  </div>
);

/** Onde você passou o tempo: rede / meio / fundo e esquerda / centro / direita. Cada grupo soma 100%. */
export default function ZoneBars({ data }: { data: HeatGrid }) {
  const z = zoneShares(data);
  if (!z) return null;
  return (
    <div style={{ display: "grid", gap: 6 }}>
      <b>Onde você ficou</b>
      <Row label="Rede" pct={z.depth.rede} /><Row label="Meio" pct={z.depth.meio} /><Row label="Fundo" pct={z.depth.fundo} />
      <span style={{ height: 4 }} />
      <Row label="Esquerda" pct={z.lateral.esquerda} /><Row label="Centro" pct={z.lateral.centro} /><Row label="Direita" pct={z.lateral.direita} />
      <span className="mu" style={{ fontSize: 13 }}>Percentuais do tempo na sua metade da quadra ({z.seconds} s medidos). Rede: até 3 m da rede; fundo: a partir de 5 m. Esquerda e direita como vistas na tela.</span>
    </div>
  );
}
