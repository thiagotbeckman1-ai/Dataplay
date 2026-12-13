import { useTheme } from "./lib/theme";
import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { Navigate, NavLink, Outlet, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "./lib/auth";
import NewPassword from "./pages/NewPassword";
import { supabase } from "./lib/supabase";
import { useProfile, useUnreadCount } from "./lib/queries";
import { forceUpdate } from "./lib/push";
import * as Ic from "./lib/icons";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import Home from "./pages/Home";
import History from "./pages/History";
import Profile from "./pages/Profile";
import NewAnalysis from "./pages/NewAnalysis";
import AnalysisDetail from "./pages/AnalysisDetail";
import Ledger from "./pages/Ledger";
import Coach from "./pages/Coach";
import Racket from "./pages/Racket";
import Plans from "./pages/Plans";
import { UpdateBanner } from "./components/UpdateBanner";
import Notifications from "./pages/Notifications";
import Support from "./pages/Support";
import Evolution from "./pages/Evolution";
import Training from "./pages/Training";
import { Privacy, Terms } from "./pages/Legal";

// Página inicial pública: carregada só para quem não está logado (não pesa no app).
const Landing = lazy(() => import("./pages/Landing"));

const TABS: { to: string; label: string; icon: ReactNode; end?: boolean; go?: boolean }[] = [
  { to: "/", label: "Início", icon: <Ic.Home />, end: true },
  { to: "/history", label: "Relatórios", icon: <Ic.List /> },
  { to: "/new", label: "Analisar", icon: <Ic.Plus />, go: true },
  { to: "/coach", label: "Treinador", icon: <Ic.Chat /> },
  { to: "/profile", label: "Perfil", icon: <Ic.User /> },
];

/** Força a busca da versão mais nova do app (útil no app instalado, onde o aviso automático pode demorar). */
function UpdateNow() {
  const [busy, setBusy] = useState(false);
  return (
    <button disabled={busy} onClick={async () => { setBusy(true); try { await forceUpdate(); } catch { location.reload(); } }}>
      🔄 {busy ? "Atualizando…" : "Atualizar o app"}
    </button>
  );
}

function Drawer({ onClose }: { onClose: () => void }) {
  const [theme, toggleTheme] = useTheme();
  const profile = useProfile();
  const nav = useNavigate();
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  const link = (to: string, icon: ReactNode, label: string) => (
    <NavLink to={to} end={to === "/"} onClick={onClose} className={({ isActive }) => (isActive ? "on" : "")}>{icon}{label}</NavLink>
  );
  return (
    <>
      <div className="scrim" onClick={onClose} aria-hidden="true" />
      <nav className="menu" aria-label="Menu">
        <strong className="brand" style={{ margin: "0 12px", fontSize: 22, display: "flex", alignItems: "center", gap: 8 }}><img src="/icons/logo-ball.png" alt="" width={32} height={32} />DataPlay</strong>
        <span className="who">{profile.data?.display_name ?? "Atleta"}</span>
        <h3>Recursos</h3>
        {link("/evolution", <Ic.List />, "Evolução e metas")}
        {link("/training", <Ic.Plus />, "Plano de treino")}
        {link("/racket", <Ic.Racket />, "Análise de raquete")}
        {link("/plans", <Ic.Card />, "Planos")}
        {link("/ledger", <Ic.Coins />, "Créditos")}
        {link("/notifications", <Ic.Bell />, "Avisos")}
        {link("/suporte", <Ic.Help />, "Suporte")}
        <div style={{ flex: 1 }} />
        <button onClick={toggleTheme}>{theme === "dark" ? "☀️ Tema claro" : "🌙 Tema escuro"}</button>
        <UpdateNow />
        <button onClick={async () => { await supabase.auth.signOut(); onClose(); nav("/login"); }}><Ic.Logout />Sair</button>
      </nav>
    </>
  );
}

function Shell() {
  const { session, loading } = useAuth();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  const unread = useUnreadCount();
  useEffect(() => { window.scrollTo(0, 0); }, [loc.pathname]);
  if (loading) return <p className="center mu">Carregando…</p>;
  if (!session) return loc.pathname === "/"
    ? <Suspense fallback={<p className="center mu">Carregando…</p>}><Landing /></Suspense>
    : <Navigate to="/login" replace />;
  const n = unread.data ?? 0;
  return (
    <div className="app">
      <header className="top">
        <button className="icon-btn" aria-label="Abrir menu" aria-expanded={open} onClick={() => setOpen(true)}><Ic.Menu /></button>
        <strong className="brand" style={{ display: "flex", alignItems: "center", gap: 8 }}><img src="/icons/logo-ball.png" alt="" width={28} height={28} />DataPlay</strong>
        <NavLink to="/suporte" state={{ from: loc.pathname }} className="icon-btn plain" aria-label="Suporte"><Ic.Help /></NavLink>
        <NavLink to="/notifications" className="icon-btn plain" aria-label={n ? `Avisos, ${n} não lidos` : "Avisos"}>
          <Ic.Bell />{n > 0 && <span className="badge">{n > 9 ? "9+" : n}</span>}
        </NavLink>
      </header>
      {open && <Drawer onClose={() => setOpen(false)} />}
      <main><Outlet /></main>
      <nav className="tabbar" aria-label="Principal">
        {TABS.map((t) => (
          <NavLink key={t.to} to={t.to} end={t.end} className={({ isActive }) => `tab${t.go ? " go" : ""}${isActive ? " on" : ""}`}>
            {t.go ? <span className="pill">{t.icon}</span> : t.icon}
            {t.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

function Public({ children }: { children: JSX.Element }) {
  const { session, loading } = useAuth();
  if (loading) return <p className="center mu">Carregando…</p>;
  return session ? <Navigate to="/" replace /> : children;
}

export default function App() {
  const { session, recovery } = useAuth();
  // Depois do link ou do código de "Esqueci minha senha", a pessoa define a nova senha antes de usar o app.
  if (session && recovery) return <NewPassword />;
  return (
    <>
    <UpdateBanner />
    <Routes>
      <Route path="/login" element={<Public><Login /></Public>} />
      <Route path="/signup" element={<Public><Signup /></Public>} />
      <Route path="/termos" element={<Terms />} />
      <Route path="/privacidade" element={<Privacy />} />
      <Route element={<Shell />}>
        <Route index element={<Home />} />
        <Route path="history" element={<History />} />
        <Route path="plans" element={<Plans />} />
        <Route path="racket" element={<Racket />} />
        <Route path="evolution" element={<Evolution />} />
        <Route path="training" element={<Training />} />
        <Route path="coach" element={<Coach />} />
        <Route path="ledger" element={<Ledger />} />
        <Route path="profile" element={<Profile />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="suporte" element={<Support />} />
        <Route path="new" element={<NewAnalysis />} />
        <Route path="analysis/:id" element={<AnalysisDetail />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </>
  );
}
