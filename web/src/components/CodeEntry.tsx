import { useState } from "react";
import { supabase } from "../lib/supabase";
import { authError } from "../lib/auth";

/**
 * Código enviado por e-mail (como no SearchIN): a pessoa digita o código no próprio app, o que funciona também
 * no app instalado no iPhone, onde o link do e-mail abriria no Safari. O link continua valendo como alternativa.
 */
export default function CodeEntry({ email, type, onDone, onBack }: { email: string; type: "signup" | "recovery"; onDone: () => void; onBack: () => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok?: boolean; t: string } | null>(null);

  const verify = async () => {
    const token = code.replace(/\D/g, "");
    if (token.length < 6) return setMsg({ t: "Digite o código que chegou no seu e-mail." });
    setBusy(true); setMsg(null);
    const { error } = await supabase.auth.verifyOtp({ email, token, type });
    setBusy(false);
    if (error) return setMsg({ t: authError(error.message) });
    onDone();
  };
  const resend = async () => {
    setBusy(true); setMsg(null);
    const { error } = type === "signup"
      ? await supabase.auth.resend({ type: "signup", email })
      : await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
    setBusy(false);
    setMsg(error ? { t: authError(error.message) } : { ok: true, t: "Enviamos um novo código. Confira também o spam." });
  };

  return (
    <div className="narrow" style={{ gap: 12 }}>
      <img src="/icons/logo-ball.png" alt="" width={56} height={56} />
      <h1>{type === "signup" ? "Confirme seu e-mail" : "Redefinir senha"}</h1>
      <p className="mu" style={{ margin: 0 }}>Enviamos um código para <b>{email}</b>. Digite abaixo. Se não encontrar, veja a caixa de spam.</p>
      <label>Código
        <input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 10))} onKeyDown={(e) => e.key === "Enter" && verify()}
          inputMode="numeric" autoComplete="one-time-code" placeholder="000000" style={{ fontSize: 26, letterSpacing: ".3em", textAlign: "center" }} />
      </label>
      {msg && <span className={msg.ok ? "ok" : "er"} role="alert">{msg.t}</span>}
      <button className="btn" disabled={busy} onClick={verify}>{busy ? "Conferindo…" : "Confirmar código"}</button>
      <button type="button" className="btn ghost" disabled={busy} onClick={resend}>Reenviar código</button>
      <button type="button" className="link" style={{ alignSelf: "center" }} onClick={onBack}>Voltar</button>
      <span className="mu" style={{ fontSize: 13, textAlign: "center" }}>Também dá para tocar no botão do e-mail.</span>
    </div>
  );
}
