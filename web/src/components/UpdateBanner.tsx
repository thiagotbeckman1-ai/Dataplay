import { useEffect, useState } from "react";

/** Aviso "Nova versão disponível": aparece quando um service worker novo está esperando. */
export function UpdateBanner() {
  const [worker, setWorker] = useState<ServiceWorker | null>(null);
  useEffect(() => {
    const on = (e: Event) => setWorker((e as CustomEvent<ServiceWorker>).detail);
    window.addEventListener("dataplay:update", on);
    return () => window.removeEventListener("dataplay:update", on);
  }, []);
  if (!worker) return null;
  return (
    <div role="alert" style={{ position: "fixed", left: 12, right: 12, bottom: 84, zIndex: 50, background: "#111827", border: "1px solid #4ade80", borderRadius: 14, padding: "12px 14px", display: "flex", gap: 12, alignItems: "center", boxShadow: "0 8px 24px #0008" }}>
      <span style={{ flex: 1, fontSize: 14 }}>Nova versão do DataPlay disponível.</span>
      <button className="btn ghost" style={{ minHeight: 36 }} onClick={() => setWorker(null)}>Depois</button>
      <button className="btn" style={{ minHeight: 36 }} onClick={() => worker.postMessage({ type: "SKIP_WAITING" })}>Atualizar</button>
    </div>
  );
}
