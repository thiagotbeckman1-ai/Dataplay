import { useEffect, useRef, useState } from "react";
import { callFunction, ERROR_TEXT } from "../lib/api";
import { supabase } from "../lib/supabase";
import { useLatestSuggestions } from "../lib/queries";
import { Dashboard } from "./Home";
import { TopicPie } from "../components/TopicPie";
import { Rich } from "../components/Rich";
import { canSpeech, SpeechButton } from "../components/SpeechButton";
import { canRecord, fmt, VoiceRecorder, type Recorded } from "../components/VoiceRecorder";

type Msg = { role: "user" | "assistant"; content: string; audioUrl?: string; seconds?: number; pending?: boolean };

const toBase64 = (b: Blob) => new Promise<string>((res, rej) => { const f = new FileReader(); f.onload = () => res(String(f.result).split(",")[1] ?? ""); f.onerror = () => rej(f.error); f.readAsDataURL(b); });

export default function Coach() {
  const [convId, setConvId] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState("");
  const [usage, setUsage] = useState<{ used: number; limit: number } | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const sug = useLatestSuggestions();

  useEffect(() => {
    (async () => {
      const { data: c } = await supabase.from("ai_conversations").select("id").order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (!c) return;
      const { data } = await supabase.from("ai_messages").select("role, content").eq("conversation_id", c.id).order("created_at");
      setConvId(c.id); setMsgs((data ?? []) as Msg[]);
    })();
  }, []);
  useEffect(() => { bottom.current?.scrollIntoView({ block: "nearest" }); }, [msgs, sending]);

  const ask = async (q: string) => {
    try {
      const r = await callFunction<{ conversationId: string; reply: string; used: number; limit: number }>("coach-chat", { conversationId: convId, message: q });
      setConvId(r.conversationId); setUsage({ used: r.used, limit: r.limit });
      setMsgs((m) => [...m, { role: "assistant", content: r.reply }]);
    } catch (e) {
      setMsgs((m) => m.slice(0, -1)); setText(q); // devolve a mensagem ao campo
      setError(ERROR_TEXT[(e as { code?: string }).code ?? "internal"] ?? ERROR_TEXT.internal);
    }
  };

  const send = async () => {
    const q = text.trim();
    if (!q || sending) return;
    setSending(true); setError(""); setText("");
    setMsgs((m) => [...m, { role: "user", content: q }]);
    await ask(q);
    setSending(false);
  };

  const sendAudio = async (r: Recorded) => {
    if (sending) return;
    setSending(true); setError("");
    const audioUrl = URL.createObjectURL(r.blob);
    setMsgs((m) => [...m, { role: "user", content: "Transcrevendo seu áudio…", audioUrl, seconds: r.seconds, pending: true }]);
    let q = "";
    try {
      q = (await callFunction<{ text: string }>("coach-transcribe", { audio: await toBase64(r.blob), mime: r.mime })).text;
    } catch (e) {
      setMsgs((m) => m.slice(0, -1));
      setError(ERROR_TEXT[(e as { code?: string }).code ?? "internal"] ?? ERROR_TEXT.internal);
      setSending(false); return;
    }
    setMsgs((m) => m.map((x, i) => (i === m.length - 1 ? { ...x, content: q, pending: false } : x)));
    await ask(q);
    setSending(false);
  };

  return (
    <>
      <h1>Treinador virtual</h1>
      <Dashboard />
      <TopicPie refresh={msgs.length} />
      {(sug.data?.exercises.length || sug.data?.improvements.length) ? (
        <section className="card">
          <h2>Sugestões a partir dos seus vídeos</h2>
          <ul>{[...(sug.data?.improvements ?? []).slice(0, 3), ...(sug.data?.exercises ?? []).slice(0, 3)].map((x, i) => <li key={i}>{x}</li>)}</ul>
          <span className="mu" style={{ fontSize: 13 }}>Vêm da sua análise concluída mais recente e são baseadas em quadros amostrados.</span>
        </section>
      ) : null}
      <section className="card chat" aria-live="polite">
        <div className="row"><h2>Conversa</h2><button className="btn ghost" style={{ minHeight: 36 }} onClick={() => { setConvId(null); setMsgs([]); setError(""); }}>Nova conversa</button></div>
        {msgs.length === 0 && <span className="mu">Pergunte sobre técnica, tática, exercícios ou os resultados das suas análises. Só falo do seu jogo com base nos seus vídeos analisados; sem análise concluída, não invento dados.</span>}
        {msgs.map((m, i) => <div key={i} className={`bb ${m.role}`} style={{ alignSelf: m.role === "user" ? "flex-end" : "flex-start" }}>{m.audioUrl && <audio src={m.audioUrl} controls preload="metadata" className="aud" aria-label={`Áudio de ${fmt(m.seconds ?? 0)}`} />}{m.role === "assistant" ? <Rich text={m.content} /> : m.content}</div>)}
        {sending && <div className="bb mu">Digitando…</div>}
        <div ref={bottom} />
        {error && <span className="er" role="alert">{error}</span>}
        <div className="send">
          <input value={text} maxLength={1000} placeholder="Digite ou toque no 🎤 e fale" aria-label="Mensagem" disabled={sending}
            onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} />
          {canSpeech()
            ? (listening || !text.trim()
              ? <SpeechButton base={text} onText={setText} onListening={setListening} onError={setError} disabled={sending} />
              : <button className="btn" onClick={send} disabled={sending}>Enviar</button>)
            : text.trim() || !canRecord()
              ? <button className="btn" onClick={send} disabled={sending || !text.trim()}>Enviar</button>
              : <VoiceRecorder disabled={sending} onDone={sendAudio} onError={setError} />}
        </div>
        {usage && <span className="mu" style={{ fontSize: 13 }}>Mensagens hoje: {usage.used}/{usage.limit}</span>}
      </section>
    </>
  );
}
