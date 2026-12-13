import { useState } from "react";
import { useLocation } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../lib/supabase";
import { LEGAL } from "../lib/legal";

type Ticket = { id: number; message: string; status: "aberto" | "resolvido"; reply: string | null; replied_at: string | null; created_at: string };

const when = (s: string) => new Date(s).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

/** Suporte: o atleta escreve, a equipe responde pelo Painel GTS e a resposta aparece aqui (e no sino). */
export default function Support() {
  const loc = useLocation();
  const from = (loc.state as { from?: string } | null)?.from ?? "";
  const qc = useQueryClient();
  const list = useQuery({
    queryKey: ["support"],
    queryFn: async () => {
      const { data, error } = await supabase.from("support_tickets").select("id, message, status, reply, replied_at, created_at").order("created_at", { ascending: false }).limit(30);
      if (error) throw error;
      return (data ?? []) as Ticket[];
    },
  });
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sent, setSent] = useState(false);

  const send = async () => {
    const message = msg.trim();
    if (message.length < 3) { setErr("Escreva um pouco mais sobre o que aconteceu."); return; }
    setBusy(true); setErr("");
    const { error } = await supabase.from("support_tickets").insert({ message: message.slice(0, 4000), page: from.slice(0, 200) || null });
    setBusy(false);
    if (error) { setErr(/Muitos chamados/.test(error.message) ? "Você enviou muitos chamados hoje. Tente de novo amanhã ou escreva para o e-mail abaixo." : "Não foi possível enviar agora. Tente de novo."); return; }
    setMsg(""); setSent(true);
    qc.invalidateQueries({ queryKey: ["support"] });
  };

  return (
    <>
      <h1>Suporte</h1>
      <section className="card">
        <h2>Fale com a equipe DataPlay</h2>
        <span className="mu">Conte o que aconteceu: qual tela, o que você tentou fazer e a mensagem de erro, se apareceu. A resposta chega aqui e no sino de avisos.</span>
        <textarea rows={5} maxLength={4000} value={msg} onChange={(e) => { setMsg(e.target.value); setSent(false); }} placeholder="Ex.: o PDF da Análise 2 não gera, aparece “Não foi possível gerar o PDF”." aria-label="Sua mensagem" />
        <button className="btn" disabled={busy || !msg.trim()} onClick={send}>{busy ? "Enviando…" : "Enviar"}</button>
        {sent && <span className="ok" role="status">Recebemos sua mensagem. Respondemos o quanto antes.</span>}
        {err && <span className="er" role="alert">{err}</span>}
        <span className="mu" style={{ fontSize: 13 }}>Se preferir, escreva para <a href={`mailto:${LEGAL.contactEmail}`}>{LEGAL.contactEmail}</a>.</span>
      </section>

      <h2>Seus chamados</h2>
      {list.isLoading && <p className="mu">Carregando…</p>}
      {list.isError && <div className="card er">Não conseguimos carregar seus chamados.</div>}
      {list.data?.length === 0 && <div className="card mu">Nenhum chamado ainda.</div>}
      {list.data?.map((t) => (
        <section key={t.id} className="card">
          <div className="row"><span className="mu" style={{ fontSize: 13 }}>{when(t.created_at)}</span><span className={`chip${t.status === "aberto" ? " warn" : ""}`}>{t.status === "aberto" ? "Aguardando resposta" : "Resolvido"}</span></div>
          <span style={{ whiteSpace: "pre-wrap" }}>{t.message}</span>
          {t.reply && (
            <div className="card accent" style={{ margin: 0 }}>
              <b>Resposta da equipe{t.replied_at ? ` · ${when(t.replied_at)}` : ""}</b>
              <span style={{ whiteSpace: "pre-wrap" }}>{t.reply}</span>
            </div>
          )}
        </section>
      ))}
    </>
  );
}
