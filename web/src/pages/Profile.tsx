import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "../lib/supabase";
import { useProfile } from "../lib/queries";

export default function Profile() {
  const qc = useQueryClient();
  const { data } = useProfile();
  const [name, setName] = useState(""), [level, setLevel] = useState(""), [hand, setHand] = useState("");
  const [msg, setMsg] = useState<{ ok?: boolean; t: string } | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => { if (data) { setName(data.display_name ?? ""); setLevel(data.skill_level ?? ""); setHand(data.dominant_hand ?? ""); } }, [data]);

  const save = async () => {
    if (name.trim().length < 2) return setMsg({ t: "Use pelo menos 2 caracteres no nome." });
    setBusy(true);
    const { error } = await supabase.from("profiles").update({
      display_name: name.trim(), skill_level: level || null, dominant_hand: hand || null, updated_at: new Date().toISOString(),
    }).eq("id", data!.id);
    setBusy(false);
    if (error) return setMsg({ t: "Não foi possível salvar. Tente novamente." });
    qc.invalidateQueries({ queryKey: ["profile"] });
    setMsg({ ok: true, t: "Perfil salvo" });
  };

  return (
    <>
      <h1>Seu perfil esportivo</h1>
      <section className="card">
        <label>Nome ou apelido<input value={name} onChange={(e) => { setName(e.target.value); setMsg(null); }} /></label>
        <label>Nível de jogo
          <select value={level} onChange={(e) => setLevel(e.target.value)}>
            <option value="">Prefiro não informar</option><option value="iniciante">Iniciante</option><option value="intermediario">Intermediário</option><option value="avancado">Avançado</option>
          </select>
        </label>
        <label>Mão dominante
          <select value={hand} onChange={(e) => setHand(e.target.value)}>
            <option value="">Prefiro não informar</option><option value="destro">Destro</option><option value="canhoto">Canhoto</option>
          </select>
        </label>
        {msg && <span className={msg.ok ? "ok" : "er"} role="status">{msg.t}</span>}
        <button className="btn" onClick={save} disabled={busy || !data}>{busy ? "Salvando…" : "Salvar"}</button>
      </section>
      <p className="mu">Essas informações ajudam a personalizar as análises. Todas são opcionais, exceto o nome.</p>
      <button className="btn ghost" onClick={() => window.confirm("Deseja sair da sua conta?") && supabase.auth.signOut()}>Sair da conta</button>
    </>
  );
}
