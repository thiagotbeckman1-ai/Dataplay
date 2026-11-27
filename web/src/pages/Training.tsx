import { useState } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "../lib/supabase";
import { useActivePlan, useCheckins, useLatestExercises } from "../lib/queries";
import { sessionsInWeek, streakWeeks } from "../lib/training";

function Create() {
  const qc = useQueryClient(), ex = useLatestExercises();
  const [custom, setCustom] = useState(false), [pick, setPick] = useState<Set<number>>(new Set()), [perWeek, setPerWeek] = useState(2), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const items = ex.data?.items ?? [];
  const chosen = custom ? pick : new Set([0, 1, 2].filter((i) => i < items.length)); // padrão: os 3 primeiros, 2 treinos por semana
  const toggle = (i: number) => setPick((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else if (n.size < 6) n.add(i); return n; });
  const customize = () => { setPick(new Set(chosen)); setCustom(true); };
  const create = async () => {
    setBusy(true); setErr("");
    const { data: u } = await supabase.auth.getUser();
    const rows = [...chosen].sort().map((i, k) => ({ id: `e${k + 1}`, text: items[i].slice(0, 300) }));
    const { error } = await supabase.from("training_plans").insert({ user_id: u.user!.id, source_job: ex.data?.job ?? null, title: "Meu plano de treino", sessions_per_week: perWeek, items: rows });
    setBusy(false);
    if (error) setErr("Não foi possível criar o plano."); else qc.invalidateQueries({ queryKey: ["training-plan"] });
  };
  if (ex.isLoading) return <span className="mu">Carregando…</span>;
  if (!items.length) return <div className="card">Para montar um plano, conclua uma análise: os exercícios sugeridos pela IA aparecem aqui. <Link to="/new">Analisar um vídeo</Link></div>;
  return (
    <section className="card">
      <h2>{custom ? "Monte seu plano" : "Plano sugerido para você"}</h2>
      {!custom && <span className="mu">Com base na sua última análise: {chosen.size} exercícios, {perWeek} treinos por semana.</span>}
      {custom && <span className="mu">Escolha até 6 exercícios sugeridos na sua última análise.</span>}
      {custom
        ? items.map((t, i) => <label key={i} className="check"><input type="checkbox" checked={pick.has(i)} onChange={() => toggle(i)} /><span>{t}</span></label>)
        : <ul style={{ margin: 0, paddingLeft: 18 }}>{[...chosen].map((i) => <li key={i}>{items[i]}</li>)}</ul>}
      {custom && <label>Treinos por semana<select value={perWeek} onChange={(e) => setPerWeek(Number(e.target.value))}>{[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>}
      {err && <span className="er" role="alert">{err}</span>}
      <div className="grid2">
        <button type="button" className="btn" disabled={!chosen.size || busy} onClick={create}>{custom ? "Criar plano" : "Começar este plano"}</button>
        {!custom && <button type="button" className="btn ghost" onClick={customize}>Mudar</button>}
      </div>
    </section>
  );
}

export default function Training() {
  const qc = useQueryClient(), plan = useActivePlan(), checks = useCheckins(plan.data?.id);
  const [done, setDone] = useState<Set<string> | null>(null), [diff, setDiff] = useState(3), [note, setNote] = useState(""), [busy, setBusy] = useState(false), [msg, setMsg] = useState("");
  if (plan.isLoading) return <span className="mu">Carregando…</span>;
  const p = plan.data;
  if (!p) return (<><h1>Treino</h1><Create /></>);

  const dates = (checks.data ?? []).map((c) => c.done_at), now = new Date();
  const week = sessionsInWeek(dates, now), streak = streakWeeks(dates, p.sessions_per_week, now);
  const sel = done ?? new Set(p.items.map((i) => i.id));
  const refresh = () => { qc.invalidateQueries({ queryKey: ["training-checkins"] }); qc.invalidateQueries({ queryKey: ["training-plan"] }); };

  const checkin = async () => {
    setBusy(true); setMsg("");
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("training_checkins").insert({ plan_id: p.id, user_id: u.user!.id, items_done: [...sel], difficulty: diff, note: note.trim() || null });
    setBusy(false);
    if (error) return setMsg("Não foi possível registrar o treino.");
    setNote(""); setDone(null); setMsg(week + 1 >= p.sessions_per_week ? "Meta da semana cumprida! 💪" : "Treino registrado."); refresh();
  };
  const patch = async (v: Record<string, unknown>) => { await supabase.from("training_plans").update(v).eq("id", p.id); refresh(); };

  return (
    <>
      <h1>Treino</h1>
      <section className="card">
        <h2>Esta semana</h2>
        <b style={{ fontSize: 22 }}>{Math.min(week, p.sessions_per_week)} de {p.sessions_per_week} treinos</b>
        <div className="bar" role="progressbar" aria-valuenow={Math.min(100, Math.round((week / p.sessions_per_week) * 100))} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${Math.min(100, (week / p.sessions_per_week) * 100)}%` }} /></div>
        <span className="mu">{streak > 0 ? `${streak} semana(s) seguidas cumprindo a meta.` : "Cumpra a meta da semana para começar uma sequência."}</span>
      </section>
      <section className="card">
        <h2>Registrar treino de hoje</h2>
        {p.items.map((i) => (
          <label key={i.id} className="check"><input type="checkbox" checked={sel.has(i.id)} onChange={() => { const n = new Set(sel); if (n.has(i.id)) n.delete(i.id); else n.add(i.id); setDone(n); }} /><span>{i.text}</span></label>
        ))}
        <label>Quão difícil foi? (1 fácil, 5 muito difícil)<select value={diff} onChange={(e) => setDiff(Number(e.target.value))}>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
        <label>Observação (opcional)<input maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="ex.: saque travou na segunda série" /></label>
        {msg && <span role="status" className="ok">{msg}</span>}
        <button type="button" className="btn" disabled={busy || !sel.size} onClick={checkin}>Registrar treino</button>
      </section>
      <section className="card">
        <h2>Lembretes</h2>
        <label className="check"><input type="checkbox" checked={p.remind} onChange={(e) => patch({ remind: e.target.checked })} /><span>Avisar às 18h quando minha semana estiver atrasada (precisa dos avisos ligados no Início)</span></label>
        <span className="mu" style={{ fontSize: 13 }}>Depois de 2 semanas de treino, envie um novo vídeo e veja a <Link to="/evolution">evolução</Link>.</span>
      </section>
      {(checks.data?.length ?? 0) > 0 && (
        <section className="card">
          <h2>Últimos treinos</h2>
          {checks.data!.slice(0, 8).map((c) => <span key={c.id} className="mu">{new Date(c.done_at).toLocaleDateString("pt-BR")} · {c.items_done.length} exercício(s){c.difficulty ? ` · dificuldade ${c.difficulty}` : ""}{c.note ? ` · ${c.note}` : ""}</span>)}
        </section>
      )}
      <button type="button" className="btn ghost" onClick={() => { if (window.confirm("Arquivar este plano e montar outro?")) patch({ status: "archived" }); }}>Arquivar plano</button>
    </>
  );
}
