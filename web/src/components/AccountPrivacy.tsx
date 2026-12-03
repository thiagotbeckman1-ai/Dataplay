import { useState } from "react";
import { Link } from "react-router-dom";
import { callFunction, ERROR_TEXT } from "../lib/api";
import { supabase } from "../lib/supabase";

/** Direitos do titular no próprio app: baixar uma cópia dos dados e excluir a conta (LGPD). */
export default function AccountPrivacy() {
  const [busy, setBusy] = useState<"" | "export" | "delete">("");
  const [error, setError] = useState("");
  const [ask, setAsk] = useState(false);
  const [typed, setTyped] = useState("");

  const exportData = async () => {
    setBusy("export"); setError("");
    try {
      const data = await callFunction<unknown>("account-export", {});
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `dataplay-meus-dados-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    } catch (e) { setError(ERROR_TEXT[(e as { code?: string }).code ?? "internal"] ?? ERROR_TEXT.internal); }
    finally { setBusy(""); }
  };

  const deleteAccount = async () => {
    setBusy("delete"); setError("");
    try {
      await callFunction("account-delete", { confirm: "EXCLUIR" });
      await supabase.auth.signOut().catch(() => {});
      window.location.assign("/");
    } catch (e) { setError(ERROR_TEXT[(e as { code?: string }).code ?? "internal"] ?? ERROR_TEXT.internal); setBusy(""); }
  };

  return (
    <section className="card">
      <h2>Privacidade e conta</h2>
      <span className="mu" style={{ fontSize: 14 }}>Leia os <Link to="/termos">Termos de Uso</Link> e a <Link to="/privacidade">Política de Privacidade</Link>. Para não usar mais seus dados de saúde, desmarque o consentimento acima e salve.</span>
      <button className="btn ghost" disabled={busy !== ""} onClick={exportData}>{busy === "export" ? "Preparando…" : "Baixar meus dados"}</button>
      {!ask ? (
        <button className="btn ghost" style={{ borderColor: "var(--danger)", color: "var(--danger)" }} disabled={busy !== ""} onClick={() => setAsk(true)}>Excluir minha conta</button>
      ) : (
        <div role="alertdialog" aria-label="Confirmar exclusão da conta" style={{ display: "grid", gap: 8 }}>
          <span className="er">Isto apaga de vez sua conta, perfil, análises, vídeos, fotos, mensagens e créditos. Se você tem assinatura Pro, ela é cancelada. Não dá para desfazer.</span>
          <label>Para confirmar, digite EXCLUIR
            <input value={typed} autoComplete="off" onChange={(e) => setTyped(e.target.value)} />
          </label>
          <div className="grid2">
            <button className="btn" style={{ background: "var(--danger)" }} disabled={typed.trim().toUpperCase() !== "EXCLUIR" || busy !== ""} onClick={deleteAccount}>{busy === "delete" ? "Excluindo…" : "Excluir de vez"}</button>
            <button className="btn ghost" disabled={busy !== ""} onClick={() => { setAsk(false); setTyped(""); }}>Cancelar</button>
          </div>
        </div>
      )}
      {error && <span className="er" role="alert">{error}</span>}
    </section>
  );
}
