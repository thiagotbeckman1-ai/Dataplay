import { useQuery } from "@tanstack/react-query";
import { supabase } from "../lib/supabase";

type Row = { topic: string; asked: number; answered: number };
const COLORS = ["#4ade80", "#38bdf8", "#fbbf24", "#f472b6", "#a78bfa", "#fb923c", "#2dd4bf", "#f87171", "#94a3b8"];

export function slices(rows: Row[]) {
  const total = rows.reduce((s, r) => s + r.asked, 0);
  let acc = 0;
  return rows.map((r, i) => {
    const from = acc / total; acc += r.asked;
    return { ...r, pct: total ? (r.asked / total) * 100 : 0, from, to: acc / total, color: COLORS[i % COLORS.length] };
  });
}
const pt = (f: number, r: number) => [50 + r * Math.sin(f * 2 * Math.PI), 50 - r * Math.cos(f * 2 * Math.PI)];

export function TopicPie({ refresh }: { refresh?: number }) {
  const q = useQuery({
    queryKey: ["coach-topics", refresh],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("coach_topic_stats", { days: 90 });
      if (error) throw error;
      return ((data ?? []) as Row[]).map((r) => ({ ...r, asked: Number(r.asked), answered: Number(r.answered) }));
    },
  });
  const rows = q.data ?? [];
  if (!rows.length) return null;
  const s = slices(rows);
  const answered = rows.reduce((a, r) => a + r.answered, 0), asked = rows.reduce((a, r) => a + r.asked, 0);
  return (
    <section className="card">
      <h2>Temas das suas perguntas</h2>
      <div style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
        <svg viewBox="0 0 100 100" width={140} height={140} role="img" aria-label="Gráfico de pizza com os temas das perguntas ao treinador">
          {s.length === 1 ? <circle cx={50} cy={50} r={45} fill={s[0].color} /> : s.map((x) => {
            const [x1, y1] = pt(x.from, 45), [x2, y2] = pt(x.to, 45);
            return <path key={x.topic} d={`M50 50 L${x1} ${y1} A45 45 0 ${x.to - x.from > 0.5 ? 1 : 0} 1 ${x2} ${y2} Z`} fill={x.color} style={{ stroke: "var(--surface)" }} strokeWidth={0.8} />;
          })}
          <circle cx={50} cy={50} r={22} style={{ fill: "var(--surface)" }} />
          <text x={50} y={54} textAnchor="middle" fontSize={12} style={{ fill: "var(--ink)" }} fontWeight={700}>{asked}</text>
        </svg>
        <ul style={{ listStyle: "none", margin: 0, padding: 0, flex: 1, minWidth: 160 }}>
          {s.map((x) => (
            <li key={x.topic} style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14, marginBottom: 4 }}>
              <span aria-hidden style={{ width: 12, height: 12, borderRadius: 3, background: x.color, flex: "none" }} />
              <span style={{ flex: 1 }}>{x.topic}</span>
              <span className="mu">{x.asked} · {Math.round(x.pct)}%</span>
            </li>
          ))}
        </ul>
      </div>
      <span className="mu" style={{ fontSize: 13 }}>{answered} de {asked} perguntas respondidas · últimos 90 dias. Temas agrupados por palavras-chave.</span>
    </section>
  );
}
