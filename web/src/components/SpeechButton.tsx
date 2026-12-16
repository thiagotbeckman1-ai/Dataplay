import { useEffect, useRef, useState } from "react";

type Rec = { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void; abort: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null; onaudiostart: (() => void) | null };
const Ctor = (): (new () => Rec) | null => {
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};
/** iPhone/iPad: o reconhecimento do navegador é instável (no app instalado quase nunca funciona). Lá usamos o microfone do teclado, que é nativo e grátis. */
const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const canSpeech = () => typeof window !== "undefined" && !isIOS() && !!Ctor();

/**
 * Ditado por voz do próprio navegador (sem servidor, sem chave de API e sem custo): o texto vai aparecendo no campo enquanto a pessoa fala.
 * Alguns navegadores encerram o ditado após um silêncio; enquanto o botão estiver ligado, abrimos uma nova sessão e mantemos o texto já reconhecido.
 * Se o navegador não permitir o serviço (ex.: app instalado no iPhone), chama onUnavailable para a tela orientar o uso do microfone do teclado.
 */
export function SpeechButton({ base, onText, onListening, onError, onUnavailable, onDone, disabled }: {
  base: string; onText: (t: string) => void; onListening: (on: boolean) => void; onError: (m: string) => void; onUnavailable?: () => void; onDone?: (t: string) => void; disabled?: boolean;
}) {
  const [on, setOn] = useState(false);
  const rec = useRef<Rec | null>(null);
  const want = useRef(false);
  const stopped = useRef(false); // a pessoa tocou em parar
  const latest = useRef(""); // último texto reconhecido
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => { want.current = false; clearTimeout(timer.current); rec.current?.abort(); }, []);

  const finish = () => { want.current = false; clearTimeout(timer.current); rec.current = null; setOn(false); onListening(false); };

  const begin = (prefix: string) => {
    const C = Ctor(); if (!C) { finish(); onUnavailable?.(); return; }
    const r = new C();
    let heard = "";
    r.lang = "pt-BR"; r.interimResults = true; r.continuous = true;
    r.onresult = (e) => {
      let t = ""; for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript;
      heard = t;
      latest.current = (prefix + t).slice(0, 1000);
      onText(latest.current);
    };
    r.onerror = (e) => {
      if (e.error === "aborted" || (e.error === "no-speech" && want.current)) return;
      want.current = false;
      if (e.error === "service-not-allowed") { onUnavailable?.(); onError(""); }
      else if (e.error === "not-allowed") onError("Não consegui usar o microfone. Permita o microfone nas configurações do navegador ou use o microfone do teclado.");
      else onError("Não consegui entender o áudio agora. Tente de novo, digite ou use o microfone do teclado.");
    };
    r.onend = () => {
      if (!want.current) { const send = stopped.current; stopped.current = false; finish(); if (send && latest.current.trim()) onDone?.(latest.current.trim()); return; }
      const next = (prefix + heard).trim();
      begin(next ? next + " " : ""); // silêncio encerrou a sessão: continua ouvindo
    };
    // Se o microfone não abrir em 5 s (navegador sem o serviço de voz), desiste e orienta o microfone do teclado.
    r.onaudiostart = () => clearTimeout(timer.current);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      if (rec.current !== r || !want.current) return;
      want.current = false; r.abort(); finish(); onUnavailable?.();
      onError("O ditado do navegador não respondeu. Use o microfone do teclado do celular.");
    }, 5000);
    rec.current = r;
    try { r.start(); } catch { finish(); onUnavailable?.(); }
  };

  const start = () => {
    want.current = true; stopped.current = false; latest.current = base; onError(""); setOn(true); onListening(true);
    begin(base.trim() ? base.trim() + " " : "");
  };
  const stop = () => { want.current = false; stopped.current = true; rec.current?.stop(); };

  return on
    ? <button type="button" className="btn mic rec-on" aria-label="Parar de ouvir" onClick={stop}>⏹</button>
    : <button type="button" className="btn mic" aria-label="Falar a pergunta" disabled={disabled} onClick={start}>🎤</button>;
}
