import { useState, type RefObject } from "react";
import { parseTracking, type Pt, type Tracking } from "../lib/court";

const LABELS = ["canto ESQUERDO mais perto da câmera", "canto DIREITO mais perto da câmera", "canto DIREITO mais longe da câmera", "canto ESQUERDO mais longe da câmera"];
const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** Marcação opcional: 4 cantos da quadra + toque no jogador, sobre um quadro do próprio vídeo (nada é enviado além de coordenadas). */
export default function CourtPicker({ videoRef, onChange, disabled }: { videoRef: RefObject<HTMLVideoElement | null>; onChange: (t: Tracking | null) => void; disabled?: boolean }) {
  const [frame, setFrame] = useState<{ src: string; time: number } | null>(null);
  const [corners, setCorners] = useState<Pt[]>([]);
  const [player, setPlayer] = useState<Pt | null>(null);
  const [error, setError] = useState("");

  const emit = (c: Pt[], p: Pt | null, time: number) => {
    if (c.length === 4 && p) {
      const t = parseTracking({ v: 1, frameTime: time, corners: c, player: p });
      if (!t) { setError("Os cantos não formam uma quadra válida. Toque de novo, na ordem indicada."); onChange(null); return; }
      setError(""); onChange(t);
    } else onChange(null);
  };

  const capture = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return setError("Aguarde o vídeo carregar e tente de novo.");
    v.pause();
    const w = Math.min(960, v.videoWidth), h = Math.round((w / v.videoWidth) * v.videoHeight);
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    cv.getContext("2d")!.drawImage(v, 0, 0, w, h);
    setFrame({ src: cv.toDataURL("image/jpeg", 0.85), time: v.currentTime });
    setCorners([]); setPlayer(null); setError(""); onChange(null);
  };

  const tap = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!frame || disabled || player) return;
    const r = e.currentTarget.getBoundingClientRect();
    const p = { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) };
    if (corners.length < 4) { const c = [...corners, p]; setCorners(c); emit(c, null, frame.time); }
    else { setPlayer(p); emit(corners, p, frame.time); }
  };

  const undo = () => {
    if (!frame) return;
    if (player) { setPlayer(null); onChange(null); } else { const c = corners.slice(0, -1); setCorners(c); onChange(null); }
    setError("");
  };
  const reset = () => { setFrame(null); setCorners([]); setPlayer(null); setError(""); onChange(null); };

  const done = corners.length === 4 && !!player && !error;
  const instruction = !frame ? "Pause o vídeo num momento em que a quadra inteira e os 4 jogadores apareçam, e toque em “Marcar neste quadro”."
    : corners.length < 4 ? `Toque no ${LABELS[corners.length]} (${corners.length + 1}/4).`
    : !player ? "Agora toque em você, no meio do seu corpo." : "Marcação pronta.";

  return (
    <div className="court-pick">
      <span className={done ? "ok" : "mu"} role="status">{instruction}</span>
      {frame && (
        <div className="court-frame" onPointerDown={tap} style={{ touchAction: "manipulation" }}>
          <img src={frame.src} alt="Quadro do vídeo para marcar a quadra" draggable={false} />
          {corners.length > 1 && (
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <polyline points={[...corners, ...(corners.length === 4 ? [corners[0]] : [])].map((p) => `${p.x * 100},${p.y * 100}`).join(" ")} />
            </svg>
          )}
          {corners.map((p, i) => <span key={i} className="dot" style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}>{i + 1}</span>)}
          {player && <span className="dot me" style={{ left: `${player.x * 100}%`, top: `${player.y * 100}%` }}>Eu</span>}
        </div>
      )}
      {error && <span className="er" role="alert">{error}</span>}
      <div className="grid2">
        {!frame ? <button type="button" className="btn ghost" onClick={capture} disabled={disabled}>Marcar neste quadro</button>
          : <button type="button" className="btn ghost" onClick={undo} disabled={disabled || (!corners.length && !player)}>Desfazer toque</button>}
        {frame && <button type="button" className="btn ghost" onClick={reset} disabled={disabled}>Escolher outro quadro</button>}
      </div>
    </div>
  );
}
