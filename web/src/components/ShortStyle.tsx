import { useRef, useState } from "react";

export type StyleId = "narrador" | "cinematico" | "coach";
export type VoiceId = "atlas" | "orion" | "helios" | "dinamico" | "sem_voz";
export const DEFAULT_VOICE: Record<StyleId, VoiceId> = { narrador: "atlas", cinematico: "orion", coach: "helios" };
export type StyleState = { style: StyleId; voice: VoiceId; chosen: boolean; locked: boolean };

const STYLES: { id: StyleId; icon: string; name: string; text: string }[] = [
  { id: "narrador", icon: "🎙️", name: "Narrador esportivo", text: "Câmera lenta, zoom e replays dos melhores pontos, com energia." },
  { id: "cinematico", icon: "🎬", name: "Cinematográfico", text: "Câmera mais lenta e zoom mais marcante, clima de filme." },
  { id: "coach", icon: "📋", name: "Coach", text: "Sem efeitos: os trechos da análise, limpos, com legenda." },
];
const VOICES: { id: VoiceId; name: string; text: string }[] = [
  { id: "atlas", name: "Atlas", text: "Narrador esportivo, empolgante e energético" },
  { id: "orion", name: "Orion", text: "Coach cinematográfico, calmo e pausado" },
  { id: "helios", name: "Helios", text: "Coach lento e reflexivo" },
  { id: "dinamico", name: "Dinâmico", text: "Mais dinâmico: comenta a troca, o replay e a câmera lenta" },
  { id: "sem_voz", name: "Sem voz", text: "Só legendas e efeitos" },
];
export const styleName = (s: StyleId) => STYLES.find((x) => x.id === s)?.name ?? s;
export const voiceName = (v: VoiceId) => VOICES.find((x) => x.id === v)?.name ?? v;

/** Escolha do estilo e da voz. Vale uma vez por compra; depois fica travada até a próxima compra ou renovação. */
export function ShortStylePicker({ state, style, voice, onStyle, onVoice, disabled }: {
  state: StyleState; style: StyleId; voice: VoiceId; onStyle: (s: StyleId) => void; onVoice: (v: VoiceId) => void; disabled?: boolean;
}) {
  // Travado: mostra as mesmas opções (com a prévia de voz), marcando a escolha atual, para a pessoa ver o que existe.
  const locked = state.locked;
  if (locked) { style = state.style; voice = state.voice; }
  return (
    <fieldset style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: 8, minWidth: 0 }} disabled={disabled}>
      {locked && <span className="chip warn" style={{ justifySelf: "start" }}>Escolha atual: {styleName(state.style)} · {voiceName(state.voice)}. Troca liberada na próxima compra ou renovação.</span>}
      <legend style={{ fontWeight: 700, marginBottom: 4 }}>Escolha o estilo do seu vídeo</legend>
      {STYLES.map((s) => (
        <label key={s.id} className={`opt${style === s.id ? " on" : ""}`}>
          <input type="radio" name="short-style" className="sr" disabled={locked} checked={style === s.id} onChange={() => onStyle(s.id)} />
          <span style={{ fontSize: 24 }} aria-hidden="true">{s.icon}</span>
          <span><b>{s.name}</b><br /><span className="mu" style={{ fontSize: 13, fontWeight: 500 }}>{s.text}</span></span>
        </label>
      ))}
      <b style={{ marginTop: 4 }}>Escolha o narrador</b>
      {VOICES.map((v) => (
        <div key={v.id} className={`opt${voice === v.id ? " on" : ""}`} style={{ cursor: "default" }}>
          <label style={{ flex: 1, display: "flex", flexDirection: "row", alignItems: "center", gap: 12, cursor: "pointer", fontWeight: 600 }}>
            <input type="radio" name="short-voice" className="sr" disabled={locked} checked={voice === v.id} onChange={() => onVoice(v.id)} />
            <span><b>{v.name}</b><br /><span className="mu" style={{ fontSize: 13, fontWeight: 500 }}>{v.text}</span></span>
          </label>
          {v.id !== "sem_voz" && <Preview voice={v.id} />}
        </div>
      ))}
      {!locked && <span className="mu" style={{ fontSize: 13 }}>Você escolhe uma vez por compra (assinatura, renovação ou pacote). Na próxima compra, pode trocar.</span>}
    </fieldset>
  );
}

/** Toca a amostra do narrador (arquivo do próprio app). */
function Preview({ voice }: { voice: VoiceId }) {
  const a = useRef<HTMLAudioElement | null>(null), [on, setOn] = useState(false);
  const toggle = () => {
    if (!a.current) { a.current = new Audio(`/voices/${voice}.mp3`); a.current.onended = () => setOn(false); }
    if (on) { a.current.pause(); a.current.currentTime = 0; setOn(false); } else { void a.current.play().then(() => setOn(true)).catch(() => setOn(false)); }
  };
  return <button type="button" className="btn ghost" style={{ minHeight: 40, padding: "0 14px", flex: "none" }} aria-label={`${on ? "Parar" : "Ouvir"} a voz ${voiceName(voice)}`} onClick={toggle}>{on ? "⏹ Parar" : "▶ Ouvir"}</button>;
}
