import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";

/**
 * Verificação anti-robô (Cloudflare Turnstile, grátis) no cadastro, login, recuperação de senha e código.
 * A chave do site é pública (VITE_TURNSTILE_SITE_KEY). Sem ela, o componente não aparece e nada muda.
 * Ordem para ligar: 1) publicar o app com a chave; 2) só depois ligar o CAPTCHA no Supabase
 * (Authentication → Attack Protection), com a chave secreta colada lá.
 * Cada token vale para um único pedido: depois de usar, chame reset().
 */
export const CAPTCHA_KEY = ((import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) || "").trim();

type Turnstile = {
  render: (el: HTMLElement, o: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
declare global { interface Window { turnstile?: Turnstile } }

let loader: Promise<void> | null = null;
function load(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  loader ??= new Promise<void>((ok, fail) => {
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true;
    s.onload = () => ok();
    s.onerror = () => { loader = null; s.remove(); fail(new Error("captcha")); };
    document.head.appendChild(s);
  });
  return loader;
}

export type CaptchaHandle = { token: () => string | undefined; reset: () => void };

/** Mensagem para quando a pessoa clica antes de a verificação terminar. */
export const CAPTCHA_WAIT = "Aguarde a verificação anti-robô terminar (alguns segundos) e tente de novo.";

/** Token para mandar ao Supabase. `false` = a verificação está ligada mas ainda não terminou. */
export function captchaToken(c: CaptchaHandle | null): string | undefined | false {
  if (!CAPTCHA_KEY) return undefined;
  return c?.token() || false;
}

const Captcha = forwardRef<CaptchaHandle>(function Captcha(_props, ref) {
  const box = useRef<HTMLDivElement>(null);
  const id = useRef<string>();
  const tok = useRef<string>();
  const [err, setErr] = useState(false);

  useImperativeHandle(ref, () => ({
    token: () => tok.current,
    reset: () => { tok.current = undefined; if (id.current && window.turnstile) window.turnstile.reset(id.current); },
  }), []);

  useEffect(() => {
    if (!CAPTCHA_KEY) return;
    let alive = true;
    load().then(() => {
      if (!alive || !box.current || !window.turnstile) return;
      id.current = window.turnstile.render(box.current, {
        sitekey: CAPTCHA_KEY, language: "pt-br", theme: "auto", size: "flexible",
        callback: (t: string) => { tok.current = t; setErr(false); },
        "expired-callback": () => { tok.current = undefined; },
        "error-callback": () => { tok.current = undefined; setErr(true); },
      });
    }).catch(() => { if (alive) setErr(true); });
    return () => {
      alive = false;
      if (id.current && window.turnstile) window.turnstile.remove(id.current);
      id.current = undefined; tok.current = undefined;
    };
  }, []);

  if (!CAPTCHA_KEY) return null;
  return (
    <div>
      <div ref={box} style={{ minHeight: 65 }} />
      {err && <span className="er">Não foi possível carregar a verificação anti-robô. Confira a internet e recarregue a página.</span>}
    </div>
  );
});

export default Captcha;
