import { useState } from "react";
import { Link } from "react-router-dom";
import HeatMap, { type HeatData } from "./HeatMap";
import ZoneBars from "./ZoneBars";
import { useHeatHistory } from "../lib/queries";

/** Mapa de calor acumulado de todos os vídeos que tiveram mapa; dá para ver um vídeo específico. */
export default function HeatHistory() {
  const q = useHeatHistory();
  const [sel, setSel] = useState("all");
  const items = q.data ?? [];
  if (q.isLoading) return null;
  if (!items.length) return (
    <div style={{ display: "grid", gap: 4 }}>
      <b>Mapa de calor</b>
      <span className="mu" style={{ fontSize: 13 }}>Ainda sem mapa. Ao enviar um vídeo, marque você e os 4 cantos da quadra: o mapa de cada vídeo aparece na análise e o acumulado, aqui.</span>
    </div>
  );
  const pick = sel === "all" ? items : items.filter((x) => x.job === sel);
  const base = pick[0].data;
  const usable = pick.filter((x) => x.data.cols === base.cols && x.data.rows === base.rows);
  const sum: HeatData = { ...base, seconds: base.seconds.map((row, r) => row.map((_, c) => usable.reduce((a, x) => a + (x.data.seconds[r]?.[c] ?? 0), 0))) };
  const total = Math.round(sum.seconds.flat().reduce((a, b) => a + b, 0));
  return (
    <div style={{ display: "grid", gap: 8, minWidth: 0 }}>
      <b>Mapa de calor</b>
      <select aria-label="Escolher vídeo do mapa de calor" value={sel} onChange={(e) => setSel(e.target.value)} style={{ maxWidth: "100%" }}>
        <option value="all">Todos os vídeos ({items.length})</option>
        {items.map((x) => <option key={x.job} value={x.job}>{x.title} · {new Date(x.date).toLocaleDateString("pt-BR")}</option>)}
      </select>
      <HeatMap data={sum} />
      <ZoneBars data={sum} />
      <span className="mu" style={{ fontSize: 13 }}>
        {sel === "all" ? `Soma de ${usable.length} vídeo(s)` : "Este vídeo"}: {Math.floor(total / 60)} min {total % 60} s em quadra. Quanto mais forte a cor, mais tempo você ficou ali.
        {sel !== "all" && <> <Link to={`/analysis/${sel}`}>Abrir análise</Link></>}
      </span>
    </div>
  );
}
