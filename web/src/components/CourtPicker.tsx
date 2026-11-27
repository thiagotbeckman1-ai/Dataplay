import { useState, type RefObject } from "react";
import CourtGuide from "./CourtGuide";
import { parseTracking, type Pt, type Tracking } from "../lib/court";

const LABELS = ["canto ESQUERDO mais perto da câmera", "canto DIREITO mais perto da câmera", "canto DIREITO mais longe da câmera", "canto ESQUERDO mais longe da câmera"];
const clamp = (v: number) => Math.min(1, Math.max(0, v));

/**
 * Marcação em 1 toque: o usuário toca em si num quadro do vídeo. Opcionalmente (mapa de calor e distância)
 * marca também os 4 cantos da quadra. Só coordenadas são enviadas. O layout não muda de altura entre as etapas,
 * para um toque nunca "escorregar" para o botão de enviar.
 */
export default function CourtPicker({ videoRef, onChange, disabled }: { videoRef: RefObject<HTMLVideoElement | null>; onChange: (t: Tracking | null) => void; disabled?: boolean }) {
  const [frame, setFrame] = useState<{ src: string; time: number } | null>(null);
  const [player, setPlayer] = useState<Pt | null>(null);
  const [corners, setCorners] = useState<Pt[]>([]);
  const [cornerMode, setCornerMode] = useState(false);
  const [error, setError] = useState("");

  const emit = (p: Pt | null, c: Pt[], time: number) => {
    if (!p) return onChange(null);
    const t = parseTracking({ v: 1, frameTime: time, player: p, corners: c.length === 4 ? c : null });
    if (!t) { setError("Os cantos não formam uma quadra válida. Refaça os 4 toques na ordem indicada."); onChange(parseTracking({ v: 1, frameTime: time, player: p })); return; }
    setError(""); onChange(t);
  };

  const capture = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return setError("Dê play no vídeo por um instante, pause e tente de novo.");
    v.pause();
    const w = Math.min(960, v.videoWidth), h = Math.round((w / v.videoWidth) * v.videoHeight);
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    cv.getContext("2d")!.drawImage(v, 0, 0, w, h);
    setFrame({ src: cv.toDataURL("image/jpeg", 0.85), time: v.currentTime });
    setPlayer(null); setCorners([]); setCornerMode(false); setError(""); onChange(null);
  };

  const tap = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!frame || disabled) return;
    const r = e.currentTarget.getBoundingClientRect();
    const p = { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) };
    if (cornerMode) {
      if (corners.length >= 4) return;
      const c = [...corners, p]; setCorners(c); emit(player, c, frame.time);
    } else { setPlayer(p); emit(p, corners, frame.time); } // tocar de novo move a marca
  };

  const startCorners = () => { setCornerMode(true); setCorners([]); setError(""); if (player && frame) emit(player, [], frame.time); };
  const stopCorners = () => { setCornerMode(false); setCorners([]); setError(""); if (player && frame) emit(player, [], frame.time); };
  const reset = () => { setFrame(null); setPlayer(null); setCorners([]); setCornerMode(false); setError(""); onChange(null); };

  const instruction = !frame ? "Dê play no vídeo, pause num momento em que você apareça e toque em “Marcar jogador”."
    : cornerMode ? (corners.length < 4 ? `Quadra inteira, canto ${corners.length + 1} de 4: toque no ${LABELS[corners.length]}.` : "Cantos marcados. O relatório terá mapa de calor e distância.")
    : !player ? "Toque em você, no meio do seu corpo." : "Jogador marcado. Toque de novo para corrigir, ou adicione o mapa de calor.";
  const ready = !!player && !error;

  return (
    <div className="court-pick">
      <span className={ready ? "ok" : "mu"} role="status" style={{ minHeight: "2.8em" }}>{instruction}</span>
      {cornerMode && <CourtGuide />}
      {frame && (
        <div className="court-frame" onPointerDown={tap} style={{ touchAction: "manipulation" }}>
          <img src={frame.src} alt="Quadro do vídeo para marcar o jogador" draggable={false} />
          {corners.length > 1 && (
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <polyline points={[...corners, ...(corners.length === 4 ? [corners[0]] : [])].map((p) => `${p.x * 100},${p.y * 100}`).join(" ")} />
            </svg>
          )}
          {corners.map((p, i) => <span key={i} className="dot" style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}>{i + 1}</span>)}
          {player && <span className="dot me" style={{ left: `${player.x * 100}%`, top: `${player.y * 100}%` }}>Eu</span>}
        </div>
      )}
      <span className="er" role="alert" style={{ minHeight: "1.4em" }}>{error}</span>
      <div className="grid2">
        {!frame
          ? <button type="button" className="btn" onClick={capture} disabled={disabled}>Marcar jogador</button>
          : cornerMode
            ? <button type="button" className="btn ghost" onClick={stopCorners} disabled={disabled}>Sem mapa de calor</button>
            : <button type="button" className="btn ghost" onClick={startCorners} disabled={disabled || !player}>+ Mapa de calor (4 toques)</button>}
        <button type="button" className="btn ghost" onClick={reset} disabled={disabled || !frame}>Outro quadro</button>
      </div>
    </div>
  );
}
