import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { callFunction, ERROR_TEXT } from "../lib/api";

/** Apagar com confirmação em duas etapas. Remove o vídeo, o relatório e o vídeo de melhores momentos; não devolve créditos. */
export default function DeleteAnalysis({ jobId, onDeleted, compact }: { jobId: string; onDeleted?: () => void; compact?: boolean }) {
  const qc = useQueryClient();
  const [ask, setAsk] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const run = async () => {
    setBusy(true); setError("");
    try {
      await callFunction("delete-analysis", { jobId });
      qc.invalidateQueries();
      onDeleted?.();
    } catch (e) { setError(ERROR_TEXT[(e as { code?: string }).code ?? "internal"] ?? ERROR_TEXT.internal); setBusy(false); }
  };
  if (!ask) return <button type="button" className="btn ghost" style={compact ? { padding: "6px 10px", fontSize: 13 } : undefined} onClick={() => setAsk(true)}>Apagar análise</button>;
  return (
    <div role="alertdialog" aria-label="Confirmar exclusão" style={{ display: "grid", gap: 8 }}>
      <span className="er">Apagar de vez o vídeo, o relatório e o vídeo de melhores momentos? Não dá para desfazer e os créditos não voltam.</span>
      {error && <span className="er" role="alert">{error}</span>}
      <div className="grid2">
        <button type="button" className="btn" disabled={busy} onClick={run}>{busy ? "Apagando…" : "Sim, apagar"}</button>
        <button type="button" className="btn ghost" disabled={busy} onClick={() => setAsk(false)}>Manter</button>
      </div>
    </div>
  );
}
