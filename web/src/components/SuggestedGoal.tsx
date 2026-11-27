import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "../lib/supabase";
import { useAnalysisHistory, useGoals } from "../lib/queries";
import { suggestGoal } from "../lib/evolution";

const key = (job: string, skill: string) => `dp-goal-skip:${job}:${skill}`;
const skipped = (job: string, skill: string) => { try { return localStorage.getItem(key(job, skill)) === "1"; } catch { return false; } };

/** Meta sugerida pelo app: um toque para aceitar. `onlyJob`: só aparece na análise mais recente. */
export default function SuggestedGoal({ onlyJob }: { onlyJob?: string }) {
  const qc = useQueryClient(), hist = useAnalysisHistory(), goals = useGoals();
  const [err, setErr] = useState(""), [hide, setHide] = useState(false);
  const data = hist.data ?? [];
  const sug = goals.data && data.length ? suggestGoal(data, goals.data) : null;
  const last = data[data.length - 1];
  if (!sug || !last || hide || (onlyJob && onlyJob !== last.job) || skipped(last.job, sug.skill)) return null;
  const accept = async () => {
    setErr("");
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("athlete_goals").insert({ user_id: u.user!.id, kind: "skill_share", skill: sug.skill, target: sug.target, baseline: sug.baseline });
    if (error) setErr(error.message.includes("goal_limit") ? "Você já tem 3 metas em aberto." : "Não foi possível criar a meta.");
    else { qc.invalidateQueries({ queryKey: ["goals"] }); setHide(true); }
  };
  const skip = () => { try { localStorage.setItem(key(last.job, sug.skill), "1"); } catch { /* sem armazenamento: só some desta vez */ } setHide(true); };
  return (
    <section className="card" aria-label="Meta sugerida">
      <b>Sugestão do DataPlay: melhorar {sug.label.toLowerCase()}</b>
      <span className="mu">Hoje {sug.baseline}% do que a IA viu em {sug.label.toLowerCase()} são pontos fortes. Que tal chegar a {sug.target}% nas próximas análises?</span>
      {err && <span className="er" role="alert">{err}</span>}
      <div className="grid2"><button type="button" className="btn" onClick={accept}>Aceitar meta</button><button type="button" className="btn ghost" onClick={skip}>Agora não</button></div>
    </section>
  );
}
