import { useEffect, useRef, useState } from "react";

export type Recorded = { blob: Blob; mime: string; seconds: number };
const MAX_SECONDS = 60;
const MIMES = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"];
const pickMime = () => (typeof MediaRecorder === "undefined" ? "" : MIMES.find((m) => MediaRecorder.isTypeSupported(m)) ?? "");
export const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
export const canRecord = () => typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia && !!pickMime();

/** Gravador de voz estilo WhatsApp: toque no microfone, fale, toque em enviar (ou na lixeira para cancelar). */
export function VoiceRecorder({ onDone, disabled, onError }: { onDone: (r: Recorded) => void; disabled?: boolean; onError: (m: string) => void }) {
  const [rec, setRec] = useState(false), [secs, setSecs] = useState(0);
  const mr = useRef<MediaRecorder | null>(null), chunks = useRef<Blob[]>([]), t0 = useRef(0), send = useRef(false), timer = useRef<number>();

  const stopTracks = () => mr.current?.stream.getTracks().forEach((t) => t.stop());
  useEffect(() => () => { window.clearInterval(timer.current); if (mr.current?.state === "recording") { send.current = false; mr.current.stop(); } stopTracks(); }, []);

  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = pickMime(); const r = new MediaRecorder(stream, { mimeType: mime });
      chunks.current = []; send.current = false;
      r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      r.onstop = () => {
        window.clearInterval(timer.current); stopTracks(); setRec(false);
        const seconds = Math.max(1, Math.round((Date.now() - t0.current) / 1000));
        if (send.current && chunks.current.length) onDone({ blob: new Blob(chunks.current, { type: mime }), mime, seconds });
      };
      mr.current = r; t0.current = Date.now(); r.start(); setRec(true); setSecs(0);
      timer.current = window.setInterval(() => {
        const s = (Date.now() - t0.current) / 1000; setSecs(s);
        if (s >= MAX_SECONDS && r.state === "recording") { send.current = true; r.stop(); }
      }, 250);
    } catch {
      onError("Não consegui acessar o microfone. Permita o microfone nas configurações do navegador e tente de novo.");
    }
  };
  const finish = (ok: boolean) => { send.current = ok; if (mr.current?.state === "recording") mr.current.stop(); };

  if (rec) return (
    <div className="rec" role="status">
      <button type="button" className="rec-x" aria-label="Cancelar gravação" onClick={() => finish(false)}>🗑</button>
      <span className="rec-dot" aria-hidden="true" /><b>{fmt(secs)}</b><span className="mu rec-hint">Gravando… toque em enviar</span>
      <button type="button" className="btn rec-go" aria-label="Enviar áudio" onClick={() => finish(true)}>➤</button>
    </div>
  );
  return <button type="button" className="btn mic" aria-label="Gravar áudio" disabled={disabled} onClick={start}>🎤</button>;
}
