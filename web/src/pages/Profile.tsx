import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "../lib/supabase";
import { useProfile } from "../lib/queries";
import AccountPrivacy from "../components/AccountPrivacy";

const INJURIES: [string, string][] = [["punho", "Punho"], ["mao_dedos", "Mão/dedos"], ["cotovelo", "Cotovelo"], ["braco", "Braço"], ["ombro", "Ombro"], ["pescoco_cervical", "Pescoço/cervical"], ["lombar", "Lombar"], ["quadril", "Quadril"], ["coxa_panturrilha", "Coxa/panturrilha"], ["joelho", "Joelho"], ["tornozelo", "Tornozelo"], ["outra", "Outra região"]];
const GOALS: [string, string][] = [["tecnica", "Melhorar a técnica"], ["saque", "Saque"], ["posicionamento", "Posicionamento"], ["tatica", "Tática de dupla"], ["condicionamento", "Condicionamento"], ["competir", "Competir"], ["prevenir_lesoes", "Prevenir lesões"]];

type Form = {
  name: string; level: string; hand: string; exp: string; position: string; style: string; freq: string; comp: string;
  birth: string; height: string; weight: string; goals: string[]; injuries: string[]; injStatus: string; injNotes: string; consent: boolean;
};
const empty: Form = { name: "", level: "", hand: "", exp: "", position: "", style: "", freq: "", comp: "", birth: "", height: "", weight: "", goals: [], injuries: [], injStatus: "", injNotes: "", consent: false };

const num = (s: string) => (s.trim() === "" ? null : Number(s));
const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

function Select({ label, value, set, options }: { label: string; value: string; set: (v: string) => void; options: [string, string][] }) {
  return (
    <label>{label}
      <select value={value} onChange={(e) => set(e.target.value)}>
        <option value="">Prefiro não informar</option>
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </label>
  );
}

function Checks({ options, value, set }: { options: [string, string][]; value: string[]; set: (v: string[]) => void }) {
  return (
    <div className="grid2">
      {options.map(([v, t]) => (
        <label key={v} style={{ flexDirection: "row", alignItems: "center", gap: 8, fontWeight: 500, minHeight: 44 }}>
          <input type="checkbox" style={{ minHeight: 0, width: 20, height: 20 }} checked={value.includes(v)} onChange={() => set(toggle(value, v))} />{t}
        </label>
      ))}
    </div>
  );
}

export default function Profile() {
  const qc = useQueryClient();
  const { data, isLoading, isError } = useProfile();
  const [f, setF] = useState<Form>(empty);
  const [msg, setMsg] = useState<{ ok?: boolean; t: string } | null>(null), [busy, setBusy] = useState(false);
  const up = <K extends keyof Form>(k: K) => (v: Form[K]) => { setF((p) => ({ ...p, [k]: v })); setMsg(null); };

  useEffect(() => {
    if (!data) return;
    setF({
      name: data.display_name ?? "", level: data.skill_level ?? "", hand: data.dominant_hand ?? "", exp: data.playing_experience ?? "",
      position: data.play_position ?? "", style: data.play_style ?? "", freq: data.play_frequency ?? "", comp: data.competition_level ?? "",
      birth: data.birth_year ? String(data.birth_year) : "", height: data.height_cm ? String(data.height_cm) : "", weight: data.weight_kg ? String(data.weight_kg) : "",
      goals: data.training_goals ?? [], injuries: data.injuries ?? [], injStatus: data.injury_status ?? "", injNotes: data.injury_notes ?? "", consent: !!data.health_consent_at,
    });
  }, [data]);

  const hasHealth = f.injuries.length > 0 || (f.injStatus !== "" && f.injStatus !== "sem_lesao") || f.injNotes.trim() !== "";

  const save = async () => {
    if (f.name.trim().length < 2) return setMsg({ t: "Use pelo menos 2 caracteres no nome." });
    const birth = num(f.birth), height = num(f.height), weight = num(f.weight);
    if (birth !== null && !(birth >= 1930 && birth <= 2020)) return setMsg({ t: "Ano de nascimento entre 1930 e 2020." });
    if (height !== null && !(height >= 120 && height <= 230)) return setMsg({ t: "Altura entre 120 e 230 cm." });
    if (weight !== null && !(weight >= 30 && weight <= 200)) return setMsg({ t: "Peso entre 30 e 200 kg." });
    if (hasHealth && !f.consent) return setMsg({ t: "Para usar suas informações de lesões, marque a autorização na seção Saúde." });
    setBusy(true);
    const { error } = await supabase.from("profiles").update({
      display_name: f.name.trim(), skill_level: f.level || null, dominant_hand: f.hand || null, playing_experience: f.exp || null,
      play_position: f.position || null, play_style: f.style || null, play_frequency: f.freq || null, competition_level: f.comp || null,
      birth_year: birth, height_cm: height, weight_kg: weight, training_goals: f.goals,
      injuries: f.injuries, injury_status: f.injStatus || null, injury_notes: f.injNotes.trim() || null,
      health_consent_at: f.consent && hasHealth ? (data?.health_consent_at ?? new Date().toISOString()) : null,
      updated_at: new Date().toISOString(),
    }).eq("id", data!.id);
    setBusy(false);
    if (error) return setMsg({ t: "Não foi possível salvar. Tente novamente." });
    qc.invalidateQueries({ queryKey: ["profile"] });
    setMsg({ ok: true, t: "Perfil salvo" });
  };

  if (isLoading) return <p className="mu">Carregando…</p>;
  if (isError) return <div className="card er" role="alert">Não consegui carregar seu perfil. Recarregue a página.</div>;

  return (
    <>
      <h1>Seu perfil esportivo</h1>
      <p className="mu" style={{ margin: 0 }}>Quanto mais você informar, mais personalizadas ficam as análises e os treinos. Tudo é opcional, exceto o nome.</p>

      <section className="card">
        <h2>Você</h2>
        <label>Nome ou apelido<input value={f.name} onChange={(e) => up("name")(e.target.value)} /></label>
        <div className="grid2">
          <label>Ano de nascimento<input type="number" inputMode="numeric" placeholder="ex.: 1985" value={f.birth} onChange={(e) => up("birth")(e.target.value)} /></label>
          <label>Altura (cm)<input type="number" inputMode="numeric" value={f.height} onChange={(e) => up("height")(e.target.value)} /></label>
          <label>Peso (kg)<input type="number" inputMode="numeric" value={f.weight} onChange={(e) => up("weight")(e.target.value)} /></label>
        </div>
      </section>

      <section className="card">
        <h2>Seu jogo</h2>
        <Select label="Nível de jogo" value={f.level} set={up("level")} options={[["iniciante", "Iniciante"], ["intermediario", "Intermediário"], ["avancado", "Avançado"]]} />
        <Select label="Tempo de prática" value={f.exp} set={up("exp")} options={[["menos_1_ano", "Menos de 1 ano"], ["1_3_anos", "1 a 3 anos"], ["3_5_anos", "3 a 5 anos"], ["mais_5_anos", "Mais de 5 anos"]]} />
        <Select label="Mão dominante" value={f.hand} set={up("hand")} options={[["destro", "Destro"], ["canhoto", "Canhoto"]]} />
        <Select label="Lado da quadra em que joga" value={f.position} set={up("position")} options={[["direita", "Direita"], ["esquerda", "Esquerda"], ["ambos", "Os dois"]]} />
        <Select label="Estilo de jogo" value={f.style} set={up("style")} options={[["ofensivo", "Ofensivo"], ["defensivo", "Defensivo"], ["equilibrado", "Equilibrado"]]} />
        <Select label="Frequência" value={f.freq} set={up("freq")} options={[["ocasional", "Ocasional"], ["1_2_semana", "1 a 2 vezes por semana"], ["3_4_semana", "3 a 4 vezes por semana"], ["5_mais_semana", "5 ou mais por semana"]]} />
        <Select label="Competição" value={f.comp} set={up("comp")} options={[["recreativo", "Só recreativo"], ["torneios_locais", "Torneios locais"], ["competitivo", "Competitivo"]]} />
        <div><b style={{ fontSize: 14 }}>Objetivos</b></div>
        <Checks options={GOALS} value={f.goals} set={up("goals")} />
      </section>

      <section className="card">
        <h2>Saúde e lesões</h2>
        <span className="mu">Tem ou teve dor ou lesão? Marque as regiões. Usamos isso só para adaptar exercícios e recomendações. Não substitui avaliação de médico ou fisioterapeuta.</span>
        <Checks options={INJURIES} value={f.injuries} set={up("injuries")} />
        <Select label="Situação atual" value={f.injStatus} set={up("injStatus")} options={[["sem_lesao", "Sem lesão"], ["recuperada", "Lesão já recuperada"], ["em_tratamento", "Em tratamento"], ["dor_recorrente", "Dor que volta com frequência"]]} />
        <label>Detalhes (opcional)<textarea rows={3} maxLength={500} value={f.injNotes} onChange={(e) => up("injNotes")(e.target.value)} placeholder="ex.: tendinite no punho direito há 3 meses, piora no saque" /></label>
        <label style={{ flexDirection: "row", alignItems: "flex-start", gap: 8, fontWeight: 500 }}>
          <input type="checkbox" style={{ minHeight: 0, width: 20, height: 20, marginTop: 2 }} checked={f.consent} onChange={(e) => up("consent")(e.target.checked)} />
          <span>Autorizo o DataPlay a usar estas informações de saúde para personalizar minhas análises e o Treinador. Posso desmarcar quando quiser.</span>
        </label>
      </section>

      {msg && <span className={msg.ok ? "ok" : "er"} role="status">{msg.t}</span>}
      <button className="btn" onClick={save} disabled={busy || !data}>{busy ? "Salvando…" : "Salvar perfil"}</button>
      <AccountPrivacy />
      <button className="btn ghost" onClick={() => window.confirm("Deseja sair da sua conta?") && supabase.auth.signOut()}>Sair da conta</button>
    </>
  );
}
