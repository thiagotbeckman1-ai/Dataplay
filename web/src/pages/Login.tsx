import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import InstallCard from "../components/InstallCard";
import { supabase } from "../lib/supabase";
import { authError, useAuth } from "../lib/auth";
import CodeEntry from "../components/CodeEntry";
import Captcha, { CAPTCHA_WAIT, captchaToken, type CaptchaHandle } from "../components/Captcha";

const schema = z.object({ email: z.string().trim().email("Informe um e-mail válido"), password: z.string().min(1, "Informe a senha") });
type Form = z.infer<typeof schema>;

export default function Login() {
  const [msg, setMsg] = useState<{ ok?: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [resetFor, setResetFor] = useState<string | null>(null); // e-mail aguardando o código de recuperação
  const { setRecovery } = useAuth();
  const cap = useRef<CaptchaHandle>(null);
  const { register, handleSubmit, getValues, formState: { errors } } = useForm<Form>({ resolver: zodResolver(schema) });

  const submit = async (v: Form) => {
    const ct = captchaToken(cap.current);
    if (ct === false) return setMsg({ t: CAPTCHA_WAIT });
    setBusy(true); setMsg(null);
    const { error } = await supabase.auth.signInWithPassword({ ...v, options: { captchaToken: ct } });
    setBusy(false); cap.current?.reset();
    if (error) setMsg({ t: error.message === "Invalid login credentials" ? "E-mail ou senha incorretos." : /not confirmed/i.test(error.message) ? "Confirme seu e-mail primeiro: use o código ou o botão que enviamos." : authError(error.message) });
  };
  const reset = async () => {
    const email = getValues("email")?.trim();
    if (!z.string().email().safeParse(email).success) return setMsg({ t: "Digite seu e-mail no campo acima primeiro." });
    const ct = captchaToken(cap.current);
    if (ct === false) return setMsg({ t: CAPTCHA_WAIT });
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin, captchaToken: ct });
    cap.current?.reset();
    if (error) return setMsg({ t: authError(error.message) });
    setResetFor(email);
  };

  if (resetFor) return <CodeEntry email={resetFor} type="recovery" onDone={() => setRecovery(true)} onBack={() => setResetFor(null)} />;

  return (
    <form className="narrow" onSubmit={handleSubmit(submit)} noValidate>
      <div><img src="/icons/logo-ball.png" alt="" width={64} height={64} style={{ display: "block", marginBottom: 8 }} /><strong className="brand" style={{ fontSize: 34 }}>DataPlay</strong><p className="mu">Seu treinador de beach tennis, a partir dos seus vídeos.</p></div>
      <h1>Entrar</h1>
      <label>E-mail<input type="email" autoComplete="email" {...register("email")} />{errors.email && <span className="er">{errors.email.message}</span>}</label>
      <label>Senha<input type="password" autoComplete="current-password" {...register("password")} />{errors.password && <span className="er">{errors.password.message}</span>}</label>
      <Captcha ref={cap} />
      {msg && <span className={msg.ok ? "ok" : "er"} role="alert">{msg.t}</span>}
      <button className="btn" disabled={busy}>{busy ? "Entrando…" : "Entrar"}</button>
      <button type="button" className="btn ghost" onClick={reset}>Esqueci minha senha</button>
      <p style={{ textAlign: "center" }}><Link to="/signup">Ainda não tenho conta</Link> · <Link to="/">Conhecer o DataPlay</Link></p>
      <InstallCard />
      <p className="mu" style={{ textAlign: "center", fontSize: 13 }}><Link to="/termos">Termos de Uso</Link> · <Link to="/privacidade">Política de Privacidade</Link></p>
    </form>
  );
}
