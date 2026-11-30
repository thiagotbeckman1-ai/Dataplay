import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "./lib/auth";
import App from "./App";
import { registerServiceWorker } from "./lib/push";
import { applyTheme, currentTheme } from "./lib/theme";
import "./styles.css";

applyTheme(currentTheme());

/**
 * App instalado no iPhone: a barra de status é translúcida e o conteúdo começa embaixo dela.
 * Alguns iOS informam a área segura (env(safe-area-inset-top)) como 0 no app instalado, e o cabeçalho
 * ficava metade escondido sob a barra. Mede o valor real e, se vier 0, usa a altura típica da barra.
 */
function fixSafeTop() {
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true || matchMedia("(display-mode: standalone)").matches;
  if (!ios || !standalone) return;
  // O iOS (26+) desfoca uma faixa logo abaixo da barra de status nos apps instalados e cobria a metade de cima
  // do menu, da logo e do sino. Um respiro extra tira o conteúdo do cabeçalho dessa faixa.
  document.documentElement.style.setProperty("--top-extra", "26px");
  const probe = document.createElement("div");
  probe.style.cssText = "position:fixed;top:0;height:env(safe-area-inset-top);visibility:hidden;pointer-events:none";
  document.body.appendChild(probe);
  const measured = probe.getBoundingClientRect().height;
  probe.remove();
  if (measured > 0) return; // o CSS já usa env() corretamente
  const notch = Math.max(screen.width, screen.height) >= 812; // iPhone X em diante
  document.documentElement.style.setProperty("--safe-top", notch ? "50px" : "20px");
}
fixSafeTop();

registerServiceWorker();

const qc = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 15_000 } } });
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={qc}><BrowserRouter><AuthProvider><App /></AuthProvider></BrowserRouter></QueryClientProvider>
  </React.StrictMode>,
);
