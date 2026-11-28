import { useEffect, useRef, useState } from "react";

type Rec = { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void; abort: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null };
const Ctor = (): (new () => Rec) | null => {
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};
export const canSpeech = () => typeof window !== "undefined" && !!Ctor();

/** Ditado por voz do próprio navegador (sem servidor e sem chave de API): o texto vai aparecendo no campo enquanto a pessoa fala. */
export function SpeechButton({ base, onText, onListening, onError, disabled }: {
  base: string; onText: (t: string) => void; onListening: (on: boolean) => void; onError: (m: string) => void; disabled?: boolean;
}) {
  const [on, setOn] = useState(false);
  const rec = useRef<Rec | null>(null);
  useEffect(() => () => rec.current?.abort(), []);

  const start = () => {
    const C = Ctor(); if (!C) return;
    const r = new C(); const prefix = base.trim() ? base.trim() + " " : "";
    r.lang = "pt-BR"; r.interimResults = true; r.continuous = true;
    r.onresult = (e) => {
      let t = ""; for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript;
      onText((prefix + t).slice(0, 1000));
    };
    r.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") onError("Não consegui usar o microfone. Permita o microfone e o reconhecimento de voz nas configurações do navegador.");
      else if (e.error === "no-speech") onError("Não ouvi nada. Toque no microfone e fale de novo.");
      else if (e.error !== "aborted") onError("Não consegui entender o áudio agora. Tente de novo ou digite.");
    };
    r.onend = () => { setOn(false); onListening(false); rec.current = null; };
    rec.current = r; onError(""); setOn(true); onListening(true);
    try { r.start(); } catch { setOn(false); onListening(false); }
  };
  const stop = () => rec.current?.stop();

  return on
    ? <button type="button" className="btn mic rec-on" aria-label="Parar de gravar" onClick={stop}>⏹</button>
    : <button type="button" className="btn mic" aria-label="Falar a pergunta" disabled={disabled} onClick={start}>🎤</button>;
}
