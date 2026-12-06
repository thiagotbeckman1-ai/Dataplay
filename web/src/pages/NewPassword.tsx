import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { authError, useAuth } from "../lib/auth";

/** Tela de nova senha: aparece depois do link ou do código de "Esqueci minha senha". */
export default function NewPassword() {
  const { setRecovery } = useAuth();
  const nav = useNavigate();
  const [pw, setPw] = useState(""), [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const save = async () => {
    if (pw.length < 8) return setMsg("Use pelo menos 8 caracteres.");
    if (pw !== pw2) return setMsg("As duas senhas não são iguais.");
    setBusy(true); setMsg("");
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return setMsg(authError(error.message));
    setRecovery(false);
    nav("/", { replace: true });
  };

  return (
    <div className="narrow" style={{ gap: 12 }}>
      <img src="/icons/logo-ball.png" alt="" width={56} height={56} />
      <h1>Crie uma nova senha</h1>
      <label>Nova senha<input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
      <label>Repita a nova senha<input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} /></label>
      {msg && <span className="er" role="alert">{msg}</span>}
      <button className="btn" disabled={busy} onClick={save}>{busy ? "Salvando…" : "Salvar nova senha"}</button>
      <button type="button" className="link" style={{ alignSelf: "center" }} onClick={() => { setRecovery(false); nav("/", { replace: true }); }}>Agora não</button>
    </div>
  );
}
