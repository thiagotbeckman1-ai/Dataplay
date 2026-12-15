import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";

/**
 * Sessão do usuário e o modo "redefinir senha": ligado quando a pessoa chega pelo link de recuperação
 * (evento PASSWORD_RECOVERY) ou confirma o código de recuperação. Enquanto ligado, o app mostra a tela de nova senha.
 */
type Auth = { session: Session | null; loading: boolean; recovery: boolean; setRecovery: (on: boolean) => void };
const Ctx = createContext<Auth>({ session: null, loading: true, recovery: false, setRecovery: () => {} });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [recovery, setRecovery] = useState(false);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false); });
    const { data } = supabase.auth.onAuthStateChange((e, s) => {
      setSession(s);
      if (e === "PASSWORD_RECOVERY") setRecovery(true);
      if (e === "SIGNED_OUT") setRecovery(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return <Ctx.Provider value={{ session, loading, recovery, setRecovery }}>{children}</Ctx.Provider>;
}
export const useAuth = () => useContext(Ctx);

/** Mensagens do Supabase Auth em português (as mais comuns). */
export function authError(m: string): string {
  if (/captcha/i.test(m)) return "A verificação anti-robô falhou ou venceu. Aguarde ela terminar de novo e tente outra vez.";
  if (/token has expired|invalid|otp/i.test(m)) return "Código inválido ou vencido. Confira os números ou peça um novo código.";
  if (/rate limit|too many|security purposes/i.test(m)) return "Muitas tentativas em pouco tempo. Aguarde um minuto e tente de novo.";
  if (/already registered/i.test(m)) return "Este e-mail já tem conta. Entre ou use \"Esqueci minha senha\".";
  if (/should be different/i.test(m)) return "A nova senha precisa ser diferente da anterior.";
  if (/weak|at least/i.test(m)) return "Senha fraca. Use pelo menos 8 caracteres, misturando letras e números.";
  return m;
}
