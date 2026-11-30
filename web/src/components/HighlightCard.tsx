import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { callFunction, ERROR_TEXT } from "../lib/api";
import { supabase } from "../lib/supabase";
import { DEFAULT_VOICE, ShortStylePicker, type StyleId, type StyleState, type VoiceId } from "./ShortStyle";

type Row = {
  id: string; status: "queued" | "processing" | "completed" | "failed"; blur_others: boolean; error_message: string | null; duration_seconds: number | null; size_bytes: number | null;
  moments: { label: string; caption: string }[]; privacy: { outside_court?: boolean; other_players?: boolean; reason?: string | null };
};

/** Nome seguro para arquivo: sem barras e caracteres especiais, até 60 caracteres. */
export const cleanName = (n: string) => n.replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().replace(/\.mp4$/i, "").slice(0, 60) || "DataPlay";

/** Vídeo de melhores momentos (9:16) com os segundos apontados na análise, legenda e a marca DataPlay, para compartilhar. */
export function HighlightCard({ analysisId, hasCorners, title }: { analysisId: string; hasCorners: boolean; title?: string }) {
  const qc = useQueryClient();
  const [blur, setBlur] = useState(true);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const fileBase = cleanName(name || `DataPlay - ${title ?? "melhores momentos"}`);
  const [error, setError] = useState("");
  const q = useQuery({
    queryKey: ["highlight", analysisId],
    queryFn: async () => { const { data, error } = await supabase.from("highlight_videos").select("*").eq("analysis_job_id", analysisId).maybeSingle(); if (error) throw error; return data as Row | null; },
    refetchInterval: (s) => (s.state.data && ["queued", "processing"].includes(s.state.data.status) ? 5000 : false),
  });
  const row = q.data;
  const sty = useQuery({ queryKey: ["short-style"], queryFn: () => callFunction<StyleState>("short-style", { action: "get" }), staleTime: 60_000 });
  const [pickStyle, setPickStyle] = useState<StyleId | null>(null), [pickVoice, setPickVoice] = useState<VoiceId | null>(null);
  const style = pickStyle ?? sty.data?.style ?? "narrador", voice = pickVoice ?? (sty.data?.chosen ? sty.data.voice : DEFAULT_VOICE[style]);
  const media = useQuery({
    queryKey: ["highlight-url", row?.id], enabled: row?.status === "completed", staleTime: 30 * 60_000,
    queryFn: async () => (await callFunction<{ url: string }>("media-url", { kind: "highlight", id: row!.id })).url,
  });

  const request = async () => {
    setBusy(true); setError("");
    try {
      if (sty.data && !sty.data.locked) { await callFunction("short-style", { action: "set", style, voice }); await qc.invalidateQueries({ queryKey: ["short-style"] }); }
      await callFunction("highlight-request", { analysisId, blurOthers: blur }); await qc.invalidateQueries({ queryKey: ["highlight", analysisId] }); }
    catch (e) { setError(ERROR_TEXT[(e as { code?: string }).code ?? "internal"] ?? ERROR_TEXT.internal); }
    finally { setBusy(false); }
  };
  const download = async () => {
    setError("");
    try { const r = await callFunction<{ url: string }>("media-url", { kind: "highlight", id: row!.id, download: true, filename: fileBase }); window.location.href = r.url; }
    catch { setError(ERROR_TEXT.internal); }
  };
  const share = async () => {
    setError("");
    try {
      const blob = await (await fetch(media.data!)).blob();
      const file = new File([blob], `${fileBase}.mp4`, { type: "video/mp4" });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: fileBase });
      else { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10_000); }
    } catch (e) { if ((e as Error).name !== "AbortError") setError("Não foi possível compartilhar. Use Baixar e envie pelo Instagram."); }
  };

  const working = row && (row.status === "queued" || row.status === "processing");
  return (
    <section className="card">
      <h2>Vídeo para compartilhar</h2>
      {!row || row.status === "failed" ? (
        <>
          <span className="mu">Gero um vídeo vertical (ideal para Reels, TikTok e Stories) com os melhores momentos, legendas, efeitos, narração e a logo do DataPlay. Sem música: você pode colocar a sua ao publicar.</span>
          {sty.data && <ShortStylePicker state={sty.data} style={style} voice={voice} onStyle={setPickStyle} onVoice={setPickVoice} disabled={busy} />}
          <label className="check">
            <input type="checkbox" checked={blur} onChange={(e) => setBlur(e.target.checked)} />
            <span>Desfocar o entorno da quadra e o rosto dos outros jogadores<br />
              <span className="mu" style={{ fontSize: 13 }}>{hasCorners ? "Usa a marcação da quadra que você fez no envio. O desfoque dos outros jogadores depende do rastreamento." : "Para desfocar, é preciso marcar os 4 cantos da quadra ao enviar o vídeo. Neste vídeo não foram marcados, então o vídeo sairá sem desfoque."}</span></span>
          </label>
          {row?.status === "failed" && <span className="er" role="alert">{row.error_message ?? "Não foi possível gerar o vídeo."}</span>}
          <button className="btn" disabled={busy} onClick={request}>{row ? "Tentar de novo" : "Criar vídeo para compartilhar"}</button>
        </>
      ) : working ? (
        <span className="mu" role="status">Montando seu vídeo… costuma levar de 1 a 3 minutos. Você pode sair desta tela: avisamos quando estiver pronto.</span>
      ) : (
        <>
          {media.data ? <video src={media.data} controls playsInline preload="metadata" style={{ width: "100%", maxHeight: 520, borderRadius: 12, background: "#000" }} /> : <span className="mu">Carregando o vídeo…</span>}
          <label>Nome do arquivo
            <input value={name} maxLength={60} placeholder={`DataPlay - ${title ?? "melhores momentos"}`} onChange={(e) => setName(e.target.value)} />
          </label>
          <div className="grid2">
            <button className="btn" disabled={!media.data} onClick={share}>Compartilhar</button>
            <button className="btn ghost" disabled={busy} onClick={request}>Gerar de novo</button>
          </div>
          <button className="btn ghost" disabled={!media.data} onClick={download}>Baixar o arquivo{row.size_bytes ? ` (${(row.size_bytes / 1048576).toFixed(1).replace(".", ",")} MB)` : ""}</button>
          {sty.data && (
            <details>
              <summary style={{ cursor: "pointer", fontWeight: 600 }}>Estilo e voz do narrador</summary>
              <div style={{ marginTop: 8 }}><ShortStylePicker state={sty.data} style={style} voice={voice} onStyle={setPickStyle} onVoice={setPickVoice} disabled={busy} /></div>
              {!sty.data.locked && <span className="mu" style={{ fontSize: 13 }}>Escolha e toque em "Gerar de novo" para montar o vídeo com o novo estilo.</span>}
            </details>
          )}
          {row.privacy?.reason && <span className="mu" style={{ fontSize: 13 }}>{row.privacy.reason}</span>}
          {row.privacy?.outside_court && <span className="mu" style={{ fontSize: 13 }}>Desfoque aplicado ao redor da quadra{row.privacy.other_players ? " e nos rostos dos outros jogadores" : ""}. É automático e pode falhar em alguns quadros: confira antes de publicar.</span>}
          <details><summary className="mu" style={{ cursor: "pointer" }}>O que entrou no vídeo</summary>
            <ul>{row.moments.map((m, i) => <li key={i}><b>{m.label}</b>: {m.caption}</li>)}</ul></details>
        </>
      )}
      {error && <span className="er" role="alert">{error}</span>}
      <span className="mu" style={{ fontSize: 12 }}>O arquivo fica guardado por 30 dias. Ao publicar, confira se quem aparece aceita ser exibido.</span>
    </section>
  );
}
