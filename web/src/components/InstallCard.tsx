import { useEffect, useState } from "react";

type Prompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
type Os = "ios" | "android" | "desktop";

const installed = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
const detect = (): Os => {
  const ua = navigator.userAgent;
  if (/iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  return /Android/i.test(ua) ? "android" : "desktop";
};
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* sem armazenamento: some só desta vez */ } };

const STEPS: Record<Os, { title: string; steps: string[]; note?: string }> = {
  ios: {
    title: "iPhone ou iPad (use o Safari)",
    steps: ["Abra o DataPlay no Safari (não funciona dentro de outros apps ou do Chrome).", "Toque no botão de compartilhar: o quadrado com uma seta para cima, na barra de baixo.", "Role a lista e toque em “Adicionar à Tela de Início”.", "Toque em “Adicionar”. O ícone do DataPlay aparece na sua tela, como qualquer app."],
  },
  android: {
    title: "Android (use o Chrome)",
    steps: ["Abra o DataPlay no Chrome.", "Toque nos 3 pontinhos no canto de cima.", "Toque em “Instalar app” (ou “Adicionar à tela inicial”).", "Confirme em “Instalar”. O ícone aparece na sua tela."],
  },
  desktop: {
    title: "Computador (Chrome ou Edge)",
    steps: ["Abra o DataPlay no Chrome ou no Edge.", "Na barra de endereço, clique no ícone de instalar (um monitor com uma seta), à direita.", "Clique em “Instalar”. O DataPlay abre em janela própria e fica no seu menu de aplicativos."],
    note: "Se não vir o ícone, abra o menu ⋮ e procure “Instalar DataPlay” ou “Salvar e compartilhar”.",
  },
};

/** Convite para instalar o app (PWA) com passo a passo por aparelho. Some se já está instalado ou se o usuário dispensar. */
export default function InstallCard() {
  const [os] = useState<Os>(detect);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [hidden, setHidden] = useState(() => installed() || get("dp-install-dismissed") === "1");
  const [open, setOpen] = useState(false), [showOther, setShowOther] = useState(false);

  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); setPrompt(e as Prompt); };
    const onInstalled = () => { setHidden(true); set("dp-install-dismissed", "1"); };
    window.addEventListener("beforeinstallprompt", onPrompt); window.addEventListener("appinstalled", onInstalled);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  }, []);

  if (hidden) return null;
  const install = async () => { if (!prompt) return setOpen((o) => !o); await prompt.prompt(); const r = await prompt.userChoice; if (r.outcome === "accepted") setHidden(true); setPrompt(null); };
  const dismiss = () => { set("dp-install-dismissed", "1"); setHidden(true); };
  const guide = (o: Os) => (
    <div key={o} style={{ display: "grid", gap: 6 }}>
      <b>{STEPS[o].title}</b>
      <ol style={{ margin: 0, paddingLeft: 20, display: "grid", gap: 4 }}>{STEPS[o].steps.map((t) => <li key={t}>{t}</li>)}</ol>
      {STEPS[o].note && <span className="mu" style={{ fontSize: 13 }}>{STEPS[o].note}</span>}
    </div>
  );
  return (
    <section className="card" aria-label="Instalar o DataPlay" style={{ minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <img src="/icons/icon-192.png" alt="" width={48} height={48} style={{ borderRadius: 12 }} />
        <div style={{ minWidth: 0 }}><b>Baixe o DataPlay como app</b><div className="mu" style={{ fontSize: 14 }}>No celular ou no computador, grátis, sem loja de aplicativos.</div></div>
      </div>
      <div className="grid2">
        <button type="button" className="btn" onClick={install}>{prompt ? "Instalar agora" : open ? "Esconder o passo a passo" : "Ver o passo a passo"}</button>
        <button type="button" className="btn ghost" onClick={dismiss}>Agora não</button>
      </div>
      {open && (
        <>
          {guide(os)}
          <button type="button" className="link" onClick={() => setShowOther(!showOther)}>{showOther ? "Esconder os outros aparelhos" : "Outro aparelho? Ver os outros passo a passo"}</button>
          {showOther && (["ios", "android", "desktop"] as Os[]).filter((o) => o !== os).map(guide)}
        </>
      )}
    </section>
  );
}
