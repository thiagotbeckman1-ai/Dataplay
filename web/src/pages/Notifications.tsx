import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "../lib/supabase";
import { useNotifications } from "../lib/queries";
import { disablePush, enablePush, pushState, type PushState } from "../lib/push";

export function PushToggle() {
  const [st, setSt] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => { pushState().then(setSt).catch(() => setSt("unsupported")); }, []);
  if (!st) return null;
  const act = async (fn: () => Promise<PushState>) => { setBusy(true); setErr(""); try { setSt(await fn()); } catch { setErr("Não foi possível alterar agora. Tente de novo."); } finally { setBusy(false); } };
  const text: Record<PushState, string> = {
    unsupported: "Este navegador não suporta notificações push.",
    "needs-install": "No iPhone, instale o DataPlay primeiro: toque em Compartilhar e depois em “Adicionar à Tela de Início”. Abra o app instalado para ativar os avisos.",
    "not-configured": "Os avisos push ainda não foram configurados neste ambiente (chave VAPID ausente). As notificações continuam aparecendo aqui no app.",
    denied: "Você bloqueou as notificações. Para ativar, libere nas configurações do navegador para este site.",
    off: "Receba um aviso quando sua análise ficar pronta, mesmo com o app fechado.",
    on: "Avisos ativados neste aparelho.",
  };
  return (
    <section className="card accent banner" aria-label="Avisos no aparelho">
      <span style={{ flex: 1, minWidth: 200 }}>{text[st]}</span>
      {st === "off" && <button className="btn" disabled={busy} onClick={() => act(enablePush)}>Ativar avisos</button>}
      {st === "on" && <button className="btn ghost" disabled={busy} onClick={() => act(disablePush)}>Desativar</button>}
      {err && <span className="er" role="alert">{err}</span>}
    </section>
  );
}

export default function Notifications() {
  const { data, isLoading, isError } = useNotifications();
  const qc = useQueryClient();
  const refresh = () => { qc.invalidateQueries({ queryKey: ["notifications"] }); qc.invalidateQueries({ queryKey: ["unread"] }); };
  const read = async (id: string) => { await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id); refresh(); };
  const readAll = async () => { await supabase.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null); refresh(); };
  const unread = (data ?? []).filter((n) => !n.read_at).length;
  return (
    <>
      <div className="row"><h1>Avisos</h1>{unread > 0 && <button className="btn ghost" style={{ minHeight: 40 }} onClick={readAll}>Marcar como lidos</button>}</div>
      <PushToggle />
      {isLoading && <p className="mu">Carregando…</p>}
      {isError && <div className="card er">Não conseguimos carregar seus avisos.</div>}
      {data?.length === 0 && <div className="card">Nenhum aviso ainda. Quando uma análise terminar, ela aparece aqui.</div>}
      {data?.map((n) => (
        <Link key={n.id} to={n.url} onClick={() => !n.read_at && read(n.id)} className={`card ${n.read_at ? "" : "unread"}`}>
          <b>{n.title}</b><span>{n.body}</span><span className="mu" style={{ fontSize: 13 }}>{new Date(n.created_at).toLocaleString("pt-BR")}</span>
        </Link>
      ))}
    </>
  );
}
