import { useState } from "react";
import { Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { supabase } from "../lib/supabase";

const schema = z.object({
  name: z.string().trim().min(2, "Informe seu nome ou apelido").max(40),
  email: z.string().trim().email("Informe um e-mail válido"),
  password: z.string().min(8, "Use pelo menos 8 caracteres"),
});
type Form = z.infer<typeof schema>;

export default function Signup() {
  const [msg, setMsg] = useState<{ ok?: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const { register, handleSubmit, formState: { errors } } = useForm<Form>({ resolver: zodResolver(schema) });

  const submit = async (v: Form) => {
    setBusy(true); setMsg(null);
    const { data, error } = await supabase.auth.signUp({ email: v.email, password: v.password, options: { data: { display_name: v.name } } });
    setBusy(false);
    if (error) return setMsg({ t: error.message });
    if (!data.session) setMsg({ ok: true, t: "Enviamos um link de confirmação ao seu e-mail. Depois de confirmar, volte e entre." });
  };

  return (
    <form className="narrow" onSubmit={handleSubmit(submit)} noValidate>
      <h1>Criar conta</h1>
      <p className="mu">Você começa com créditos gratuitos para sua primeira análise.</p>
      <label>Nome ou apelido<input {...register("name")} />{errors.name && <span className="er">{errors.name.message}</span>}</label>
      <label>E-mail<input type="email" autoComplete="email" {...register("email")} />{errors.email && <span className="er">{errors.email.message}</span>}</label>
      <label>Senha<input type="password" autoComplete="new-password" {...register("password")} />{errors.password && <span className="er">{errors.password.message}</span>}</label>
      {msg && <span className={msg.ok ? "ok" : "er"} role="alert">{msg.t}</span>}
      <button className="btn" disabled={busy}>{busy ? "Criando…" : "Criar conta"}</button>
      <p style={{ textAlign: "center" }}><Link to="/login">Já tenho conta</Link></p>
    </form>
  );
}
