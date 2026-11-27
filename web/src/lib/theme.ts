import { useEffect, useState } from "react";

export type Theme = "dark" | "light";
const KEY = "dp-theme";

export function currentTheme(): Theme {
  try { const v = localStorage.getItem(KEY); if (v === "light" || v === "dark") return v; } catch { /* sem armazenamento */ }
  return window.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

export function applyTheme(t: Theme, save = false) {
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t === "light" ? "#f4f6fb" : "#141a26");
  if (save) { try { localStorage.setItem(KEY, t); } catch { /* ignora */ } }
}

export function useTheme(): [Theme, () => void] {
  const [t, setT] = useState<Theme>(currentTheme);
  useEffect(() => applyTheme(t), [t]);
  return [t, () => { const n: Theme = t === "dark" ? "light" : "dark"; applyTheme(n, true); setT(n); }];
}
