import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { callFunction, ERROR_TEXT } from "../lib/api";

/** Apagar a raquete com confirmação em duas etapas. Remove a foto do armazenamento e o registro; não dá para desfazer. */
export default function DeleteRacket({ id, name, onDeleted }: { id: string; name: string; onDeleted?: () => void }) {
  const qc = useQueryClient();
  const [ask, setAsk] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const run = async () => {
    setBusy(true); setError("");
    try {
      await callFunction("racket-delete", { id });
      await qc.invalidateQueries({ queryKey: ["racket"] });
      setAsk(false); setBusy(false);
      onDeleted?.();
    } catch (e) { setError(ERROR_TEXT[(e as { code?: string }).code ?? "internal"] ?? ERROR_TEXT.internal); setBusy(false); }
  };
  if (!ask) return <button type="button" className="btn ghost" onClick={() => setAsk(true)}>Apagar esta raquete</button>;
  return (
    <div role="alertdialog" aria-label="Confirmar exclusão da raquete" style={{ display: "grid", gap: 8 }}>
      <span className="er">Apagar de vez a {name}, a foto e a avaliação? Não dá para desfazer.</span>
      {error && <span className="er" role="alert">{error}</span>}
      <div className="grid2">
        <button type="button" className="btn" disabled={busy} onClick={run}>{busy ? "Apagando…" : "Sim, apagar"}</button>
        <button type="button" className="btn ghost" disabled={busy} onClick={() => setAsk(false)}>Manter</button>
      </div>
    </div>
  );
}
