export type StyleId = "narrador" | "cinematico" | "coach";
export type VoiceId = "masculina" | "feminina" | "sem_voz";
export type StyleState = { style: StyleId; voice: VoiceId; chosen: boolean; locked: boolean };

const STYLES: { id: StyleId; icon: string; name: string; text: string }[] = [
  { id: "narrador", icon: "🎙️", name: "Narrador esportivo", text: "Energia máxima, câmera lenta, replays e frases como \"Que defesa!\"." },
  { id: "cinematico", icon: "🎬", name: "Cinematográfico", text: "Câmera lenta, zoom e frases curtas e marcantes." },
  { id: "coach", icon: "📋", name: "Coach DataPlay", text: "Voz calma comentando o que a análise achou: ponto forte e o que melhorar." },
];
const VOICES: { id: VoiceId; label: string }[] = [{ id: "masculina", label: "Voz masculina" }, { id: "feminina", label: "Voz feminina" }, { id: "sem_voz", label: "Sem voz" }];
export const styleName = (s: StyleId) => STYLES.find((x) => x.id === s)?.name ?? s;
export const voiceName = (v: VoiceId) => VOICES.find((x) => x.id === v)?.label ?? v;

/** Escolha do estilo e da voz. Vale uma vez por compra; depois fica travada até a próxima compra ou renovação. */
export function ShortStylePicker({ state, style, voice, onStyle, onVoice, disabled }: {
  state: StyleState; style: StyleId; voice: VoiceId; onStyle: (s: StyleId) => void; onVoice: (v: VoiceId) => void; disabled?: boolean;
}) {
  if (state.locked) return (
    <div className="mu" style={{ fontSize: 14 }}>
      Seu estilo: <b>{styleName(state.style)}</b> · <b>{voiceName(state.voice)}</b>.<br />
      Você pode trocar quando fizer uma nova compra ou renovar o plano.
    </div>
  );
  return (
    <fieldset style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: 8, minWidth: 0 }} disabled={disabled}>
      <legend style={{ fontWeight: 700, marginBottom: 4 }}>Escolha o estilo do seu vídeo</legend>
      {STYLES.map((s) => (
        <label key={s.id} className={`opt${style === s.id ? " on" : ""}`}>
          <input type="radio" name="short-style" className="sr" checked={style === s.id} onChange={() => onStyle(s.id)} />
          <span style={{ fontSize: 24 }} aria-hidden="true">{s.icon}</span>
          <span><b>{s.name}</b><br /><span className="mu" style={{ fontSize: 13, fontWeight: 500 }}>{s.text}</span></span>
        </label>
      ))}
      <div className="seg" role="radiogroup" aria-label="Voz da narração">
        {VOICES.map((v) => <button key={v.id} type="button" role="radio" aria-checked={voice === v.id} aria-selected={voice === v.id} onClick={() => onVoice(v.id)}>{v.label}</button>)}
      </div>
      <span className="mu" style={{ fontSize: 13 }}>Você escolhe uma vez por compra (assinatura, renovação ou pacote). Na próxima compra, pode trocar.</span>
    </fieldset>
  );
}
