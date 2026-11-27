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

registerServiceWorker();

const qc = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 15_000 } } });
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={qc}><BrowserRouter><AuthProvider><App /></AuthProvider></BrowserRouter></QueryClientProvider>
  </React.StrictMode>,
);
