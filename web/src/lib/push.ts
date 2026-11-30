import { supabase } from "./supabase";

const VAPID = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;

export function registerServiceWorker() {
  if (!("serviceWorker" in navigator) || import.meta.env.DEV) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").then((reg) => {
      const announce = (w: ServiceWorker | null) => { if (w && navigator.serviceWorker.controller) window.dispatchEvent(new CustomEvent("dataplay:update", { detail: w })); };
      announce(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const w = reg.installing;
        w?.addEventListener("statechange", () => { if (w.state === "installed") announce(w); });
      });
      setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000); // procura versão nova a cada 30 min
      // No app instalado o iPhone "congela" a página em segundo plano e o intervalo não roda: confere ao voltar para o app.
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") reg.update().catch(() => {}); });
    }).catch(() => {});
  });
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (!reloading) { reloading = true; location.reload(); } });
}

/**
 * Botão "Atualizar o app": busca a versão nova agora e recarrega. Se houver uma versão esperando, ativa-a;
 * senão limpa a casca guardada pelo service worker e recarrega da rede. Nunca apaga dados da conta.
 * Devolve "updated" se aplicou uma versão nova ou "reloaded" se só recarregou.
 */
export async function forceUpdate(): Promise<"updated" | "reloaded"> {
  const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
  if (reg) {
    await reg.update().catch(() => {});
    const w = reg.waiting ?? (await new Promise<ServiceWorker | null>((res) => {
      const inst = reg.installing;
      if (!inst) return res(null);
      const t = setTimeout(() => res(null), 8000);
      inst.addEventListener("statechange", () => { if (inst.state === "installed") { clearTimeout(t); res(reg.waiting ?? inst); } });
    }));
    if (w && navigator.serviceWorker.controller) { w.postMessage({ type: "SKIP_WAITING" }); return "updated"; } // controllerchange recarrega
  }
  if ("caches" in window) { const keys = await caches.keys(); await Promise.all(keys.map((k) => caches.delete(k))); }
  location.reload();
  return "reloaded";
}

export type PushState = "unsupported" | "needs-install" | "not-configured" | "denied" | "off" | "on";

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

function urlB64ToUint8(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export async function pushState(): Promise<PushState> {
  // No iPhone/iPad o push só existe com o app instalado na tela de início (iOS 16.4+).
  if (isIos() && !isStandalone()) return "needs-install";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  if (!VAPID) return "not-configured";
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === "granted" ? "on" : "off";
}

/** Deve ser chamado a partir de um toque do usuário (exigência dos navegadores). */
export async function enablePush(): Promise<PushState> {
  if (!VAPID) return "not-configured";
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return perm === "denied" ? "denied" : "off";
  const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
  await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8(VAPID) }));
  const j = sub.toJSON();
  const { error } = await supabase.rpc("save_push_subscription", { p_endpoint: sub.endpoint, p_p256dh: j.keys?.p256dh, p_auth: j.keys?.auth, p_ua: navigator.userAgent });
  if (error) { await sub.unsubscribe(); throw error; }
  return "on";
}

export async function disablePush(): Promise<PushState> {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) { await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint); await sub.unsubscribe(); }
  return "off";
}
