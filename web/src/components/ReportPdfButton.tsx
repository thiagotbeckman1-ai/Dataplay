import { useState } from "react";
import { buildReportPdf, shareOrDownload, type ReportInput } from "../lib/reportPdf";

/**
 * Dois toques: "Gerar PDF" monta o arquivo; "Compartilhar PDF" abre o compartilhamento.
 * O iPhone só permite compartilhar logo após um toque, por isso o arquivo já precisa estar pronto.
 */
export default function ReportPdfButton({ input, fileName }: { input: () => ReportInput; fileName: string }) {
  const [state, setState] = useState<"idle" | "busy" | "ready" | "error">("idle");
  const [blob, setBlob] = useState<Blob | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const make = async () => {
    setState("busy"); setMsg(null);
    try { setBlob(await buildReportPdf(input())); setState("ready"); }
    catch { setState("error"); setMsg("Não foi possível gerar o PDF. Tente de novo."); }
  };
  const share = async () => {
    if (!blob) return;
    const r = await shareOrDownload(blob, fileName);
    if (r === "downloaded") setMsg("PDF baixado. Procure em Arquivos / Downloads.");
  };

  return (
    <div className="no-print" style={{ display: "grid", gap: 6 }}>
      {state === "ready"
        ? <button className="btn" onClick={share}>📤 Compartilhar PDF</button>
        : <button className="btn ghost" disabled={state === "busy"} onClick={make}>{state === "busy" ? "Gerando PDF…" : "📄 Gerar relatório em PDF"}</button>}
      {msg && <span className={state === "error" ? "er" : "mu"} style={{ fontSize: 13, textAlign: "center" }}>{msg}</span>}
    </div>
  );
}
