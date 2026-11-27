import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { callFunction, ERROR_TEXT, uploadFile, videoDuration } from "../lib/api";
import CourtPicker from "../components/CourtPicker";
import type { Tracking } from "../lib/court";
import { useAnalysisCost, useCredits, useJobs, usePlan } from "../lib/queries";
import { nextAnalysisTitle } from "../lib/titles";

const MIME = ["video/mp4", "video/quicktime", "video/x-m4v"];

export default function NewAnalysis() {
  const nav = useNavigate(), qc = useQueryClient();
  const cost = useAnalysisCost("full"), credits = useCredits(), plan = usePlan(), jobs = useJobs();
  const [file, setFile] = useState<File | null>(null), [url, setUrl] = useState<string | null>(null);
  const [seconds, setSeconds] = useState<number | null>(null), [title, setTitle] = useState("");
  const [progress, setProgress] = useState<number | null>(null), [busy, setBusy] = useState(false);
  const [error, setError] = useState(""), [note, setNote] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null), [tracking, setTracking] = useState<Tracking | null>(null);
  // Trava curta após cada marcação: evita que o toque "escorregue" para o botão de enviar.
  const [armed, setArmed] = useState(true);
  useEffect(() => { setArmed(false); const t = setTimeout(() => setArmed(true), 1200); return () => clearTimeout(t); }, [tracking]);
  const abort = useRef<(() => void) | null>(null), cancelled = useRef(false);

  const limitMb = plan.data?.max_video_mb, limitSec = plan.data?.max_video_seconds;
  const enough = (credits.data?.available_credits ?? 0) >= (cost.data ?? 1);

  const pick = async (f?: File) => {
    setError(""); setNote("");
    if (!f) return;
    if (!MIME.includes(f.type)) return setError(ERROR_TEXT.unsupported_format);
    if (limitMb && f.size > limitMb * 1024 * 1024) return setError(`Vídeo grande demais. O limite do seu plano é ${limitMb} MB.`);
    const d = await videoDuration(f);
    if (limitSec && d && d > limitSec) return setError(`Vídeo longo demais. O limite do seu plano é ${Math.round(limitSec / 60)} min.`);
    if (url) URL.revokeObjectURL(url);
    setFile(f); setTracking(null); setSeconds(d); setUrl(URL.createObjectURL(f));
    if (!title) setTitle(nextAnalysisTitle((jobs.data ?? []).map((x) => x.title)));
  };

  const run = async () => {
    if (!file) return;
    if (title.trim().length < 2) return setError("Dê um nome à análise (pelo menos 2 caracteres).");
    if (!window.confirm(`Esta análise usa ${cost.data ?? 1} crédito(s). Você tem ${credits.data?.available_credits ?? 0}. Se houver falha técnica, o crédito volta. Enviar?`)) return;
    setBusy(true); setProgress(0); setError(""); setNote(""); cancelled.current = false;
    let jobId: string | null = null;
    try {
      const created = await callFunction<{ jobId: string; uploadUrl: string }>("create-analysis", {
        idempotencyKey: crypto.randomUUID(), title: title.trim(), analysisType: "full", filename: file.name,
        mimeType: file.type, sizeBytes: file.size, durationSeconds: seconds, ...(tracking ? { tracking } : {}),
      });
      jobId = created.jobId;
      const up = uploadFile(created.uploadUrl, file, setProgress);
      abort.current = up.abort;
      await up.done;
      await callFunction("complete-upload", { jobId });
      qc.invalidateQueries();
      nav(`/analysis/${jobId}`, { replace: true });
    } catch (e) {
      const code = (e as { code?: string }).code ?? "internal";
      if (jobId) await callFunction("cancel-analysis", { jobId }).catch(() => undefined); // devolve o crédito reservado
      qc.invalidateQueries();
      if (code === "cancelled") setNote("Envio cancelado. Seu crédito foi devolvido.");
      else setError((ERROR_TEXT[code] ?? ERROR_TEXT.internal) + (jobId ? " Seu crédito foi devolvido." : ""));
    } finally { setBusy(false); setProgress(null); abort.current = null; }
  };

  return (
    <>
      <h1>Nova análise</h1>
      <section className="card">
        <h2>1. Escolha o vídeo</h2>
        <span className="mu">MP4 ou MOV{limitMb ? `, até ${limitMb} MB` : ""}{limitSec ? ` e ${Math.round(limitSec / 60)} min` : ""}. Grave com o jogador inteiro em quadro e câmera parada. Só envie vídeos em que as pessoas filmadas autorizaram a gravação.</span>
        <label className="upload">
          <input type="file" className="sr" accept="video/mp4,video/quicktime,video/x-m4v" disabled={busy} onChange={(e) => pick(e.target.files?.[0])} />
          <span className="up-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 16V4M7 9l5-5 5 5M5 20h14" /></svg></span>
          <b>{file ? "Trocar o vídeo" : "Escolher vídeo da galeria"}</b>
          <span className="mu">{file ? file.name : "Toque aqui para selecionar"}</span>
        </label>
        {error && <span className="er" role="alert">{error}</span>}
      </section>
      {file && url && (
        <>
          <section className="card">
            <video ref={videoRef} src={url} controls playsInline preload="auto" onLoadedMetadata={(e) => { if (e.currentTarget.currentTime === 0) e.currentTarget.currentTime = 0.1; }} onError={() => setNote("Não conseguimos mostrar a prévia deste vídeo neste aparelho. Você ainda pode enviar, mas para marcar a quadra escolha um vídeo gravado pela câmera.")} />
            <label>Nome da análise<input value={title} maxLength={60} disabled={busy} onChange={(e) => setTitle(e.target.value)} /></label>
          </section>
          <section className="card">
            <h2>2. Marque você e a quadra</h2>
            <ol style={{ margin: 0, paddingLeft: 20, display: "grid", gap: 4 }}>
              <li>No vídeo acima, toque em <b>▶</b> e depois em <b>⏸</b> num momento em que você e a quadra inteira aparecem. A imagem para marcar vem do próprio vídeo, por isso ele precisa tocar um pouco.</li>
              <li>Toque em <b>Marcar jogador</b> e depois em você, no meio do corpo.</li>
              <li>Toque em <b>+ Mapa de calor</b> e nos 4 cantos da quadra inteira, dos dois lados da rede. Com isso o relatório mostra por onde você andou.</li>
            </ol>
            <span className="mu">Com 4 jogadores em quadra, a marca em você mostra à IA qual jogador analisar. Só coordenadas são enviadas.</span>
            <CourtPicker videoRef={videoRef} onChange={setTracking} disabled={busy} />
          </section>
          <section className="card">
            <h2>3. Confirme</h2>
            <span>Custo: {cost.data ?? "–"} crédito(s) · Saldo: {credits.data?.available_credits ?? "–"}</span>
            {!enough && <span className="er">Saldo insuficiente para esta análise.</span>}
            {note && <span className="mu">{note}</span>}
            {progress !== null && (
              <div><div className="bar" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${progress * 100}%` }} /></div><span className="mu">Enviando… {Math.round(progress * 100)}%</span></div>
            )}
            {busy ? <button className="btn ghost" onClick={() => { cancelled.current = true; abort.current?.(); }}>Cancelar envio</button>
              : <button className="btn" onClick={run} disabled={!enough || !cost.data || !armed}>Enviar para análise</button>}
          </section>
        </>
      )}
    </>
  );
}
