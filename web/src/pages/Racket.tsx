import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { callFunction, ERROR_TEXT, uploadFile } from "../lib/api";
import { useRackets } from "../lib/queries";
import RacketIdeal from "../components/RacketIdeal";
import { RacketPhoto } from "../components/RacketPhoto";
import DeleteRacket from "../components/DeleteRacket";

const IMAGES = ["image/jpeg", "image/png", "image/webp"];
type Alt = { kind: "catalog"; brand: string; model: string; shape: string; balance: string; weight_grams: number | null; score: number } | { kind: "profile"; label: string };
type Price = { min_brl: number; max_brl: number; source: { url: string; name: string | null } };
const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const BAL: Record<string, string> = { baixo: "baixo", medio: "médio", alto: "alto" };

export default function Racket() {
  const qc = useQueryClient();
  const list = useRackets();
  const [sel, setSel] = useState<string | null>(null);
  const [stage, setStage] = useState<"" | "upload" | "analyze">("");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [fix, setFix] = useState(false);
  const [f, setF] = useState({ brand: "", model: "" });
  const busy = stage !== "";
  const fail = (e: unknown) => setError(ERROR_TEXT[(e as { code?: string }).code ?? "internal"] ?? ERROR_TEXT.internal);
  const done = async () => { setSel(null); await qc.invalidateQueries({ queryKey: ["racket"] }); };

  const onPhoto = async (photo?: File) => {
    if (!photo) return;
    setError("");
    if (!IMAGES.includes(photo.type)) return setError(ERROR_TEXT.unsupported_image);
    try {
      setStage("upload"); setProgress(0);
      const up = await callFunction<{ imageKey: string; uploadUrl: string }>("racket-upload-url", { mimeType: photo.type, sizeBytes: photo.size });
      await uploadFile(up.uploadUrl, photo, setProgress).done;
      setStage("analyze");
      await callFunction("racket-analyze", { imageKey: up.imageKey });
      setFix(false); await done();
    } catch (e) { fail(e); } finally { setStage(""); }
  };

  const correct = async () => {
    if (!f.brand.trim() || !f.model.trim()) return setError("Informe marca e modelo.");
    setError(""); setStage("analyze");
    try { await callFunction("racket-analyze", { id: r?.id, brand: f.brand.trim(), model: f.model.trim() }); setFix(false); await done(); }
    catch (e) { fail(e); } finally { setStage(""); }
  };

  const r = list.data?.find((x) => x.id === sel) ?? list.data?.[0];
  const ev = r?.evaluation as { score: number | null; reasons: string[]; alternatives: Alt[] } | null | undefined;
  const sp = (r?.specifications ?? {}) as { source?: { url: string; name: string | null } | null; price?: Price | null; shape_from?: string | null };
  const conf = (r?.identification as { confidence?: string } | null)?.confidence;

  const picker = (
    <div className="grid2">
      <label className="btn" style={{ cursor: busy ? "default" : "pointer" }}>Tirar foto
        <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" hidden disabled={busy} onChange={(e) => { onPhoto(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
      <label className="btn ghost" style={{ cursor: busy ? "default" : "pointer" }}>Escolher da galeria
        <input type="file" accept="image/jpeg,image/png,image/webp" hidden disabled={busy} onChange={(e) => { onPhoto(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
    </div>
  );

  return (
    <>
      <h1>Minha raquete</h1>
      <RacketIdeal />
      {!r || busy ? (
        <section className="card">
          <h2>{r ? "Analisando…" : "Fotografe sua raquete"}</h2>
          <span className="mu">Tire uma foto ou escolha da galeria, mostrando a marca e o modelo. Identificamos a raquete, buscamos o preço estimado e avaliamos se combina com o seu perfil. Não precisa digitar nada.</span>
          {!busy && picker}
          {stage === "upload" && <div><div className="bar" role="progressbar" aria-valuenow={Math.round(progress * 100)}><i style={{ width: `${progress * 100}%` }} /></div><span className="mu">Enviando a foto…</span></div>}
          {stage === "analyze" && <span className="mu" role="status">Identificando a raquete e pesquisando preço e especificações. Pode levar até 1 minuto.</span>}
          {error && <span className="er" role="alert">{error}</span>}
        </section>
      ) : (
        <>
          <section className="card">
            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
              <RacketPhoto id={r.id} hasImage={!!r.image_storage_key} size={112} />
              <div><h2>{r.brand} {r.model}</h2><span className="mu" style={{ fontSize: 13 }}>Pesquisada em {new Date(r.created_at).toLocaleDateString("pt-BR")}</span></div>
            </div>
            <span className="mu">Identificação pela foto, confiança {conf ?? "baixa"}. {conf === "baixa" ? "Confira: pode estar errada." : ""}</span>
            <span>Formato: {r.shape ?? "não encontrado"}{r.shape && sp.shape_from === "foto" ? " (pela foto)" : ""} · Equilíbrio: {r.balance ? BAL[r.balance] : "não encontrado"} · Peso: {r.weight_grams ? `${r.weight_grams} g` : "não encontrado"}</span>
            {sp.price
              ? <span>Preço estimado: <b>{sp.price.min_brl === sp.price.max_brl ? brl(sp.price.min_brl) : `${brl(sp.price.min_brl)} a ${brl(sp.price.max_brl)}`}</b> <span className="mu">(<a href={sp.price.source.url} target="_blank" rel="noopener noreferrer">{sp.price.source.name ?? "fonte"}</a>; preços mudam e variam por loja)</span></span>
              : <span className="mu">Preço: não encontrei uma fonte confiável.</span>}
            {sp.source && <span className="mu">Especificações: <a href={sp.source.url} target="_blank" rel="noopener noreferrer">{sp.source.name ?? sp.source.url}</a></span>}
            {error && <span className="er" role="alert">{error}</span>}
            {picker}
            <button className="btn ghost" onClick={() => { setFix(!fix); setF({ brand: r.brand, model: r.model }); }}>Não é essa raquete?</button>
            {fix && (
              <>
                <label>Marca<input value={f.brand} maxLength={60} onChange={(e) => setF({ ...f, brand: e.target.value })} /></label>
                <label>Modelo<input value={f.model} maxLength={60} onChange={(e) => setF({ ...f, model: e.target.value })} /></label>
                <button className="btn" onClick={correct}>Buscar de novo com estes dados</button>
              </>
            )}
            <DeleteRacket key={r.id} id={r.id} name={`${r.brand} ${r.model}`} onDeleted={() => { setSel(null); setFix(false); setError(""); }} />
          </section>
          {ev && (
            <section className="card">
              <h2>Aderência ao seu perfil</h2>
              {ev.score !== null ? <span className="big">{String(ev.score).replace(".", ",")}/10</span> : null}
              <ul>{ev.reasons.map((x, i) => <li key={i}>{x}</li>)}</ul>
              <h2>Outras raquetes para o seu perfil</h2>
              <ul>{ev.alternatives.map((a, i) => <li key={i}>{a.kind === "catalog" ? `${a.brand} ${a.model} · ${a.shape} · equilíbrio ${a.balance}${a.weight_grams ? ` · ${a.weight_grams} g` : ""} (nota ${String(a.score).replace(".", ",")})` : a.label}</li>)}</ul>
              {ev.alternatives.some((a) => a.kind === "profile") && <span className="mu" style={{ fontSize: 13 }}>São perfis de características: modelos específicos só aparecem quando há um catálogo verificado cadastrado.</span>}
              <span className="mu" style={{ fontSize: 13 }}>A nota é uma estimativa por regras gerais e pelo seu perfil; não garante desempenho nem previne lesões. Para dor ou lesão, procure um profissional de saúde.</span>
            </section>
          )}
          <RacketHistory rows={list.data ?? []} current={r.id} onPick={(id) => { setSel(id); window.scrollTo({ top: 0, behavior: "smooth" }); }} />
        </>
      )}
    </>
  );
}

type HRow = { id: string; brand: string; model: string; created_at: string; image_storage_key: string | null; evaluation: { score: number | null } | null; specifications: { price?: { min_brl: number; max_brl: number } | null } | null };
function RacketHistory({ rows, current, onPick }: { rows: HRow[]; current: string; onPick: (id: string) => void }) {
  if (rows.length < 1) return null;
  const scored = rows.filter((x) => typeof x.evaluation?.score === "number");
  const best = scored.reduce<HRow | null>((b, x) => (!b || x.evaluation!.score! > b.evaluation!.score! ? x : b), null);
  const prices = rows.map((x) => x.specifications?.price).filter((p): p is { min_brl: number; max_brl: number } => !!p).map((p) => (p.min_brl + p.max_brl) / 2);
  const avg = prices.length ? prices.reduce((a, b) => a + b, 0) / prices.length : null;
  return (
    <section className="card">
      <h2>Histórico de raquetes pesquisadas</h2>
      <div className="grid2" style={{ marginBottom: 4 }}>
        <div><span className="big">{rows.length}</span><br /><span className="mu">pesquisadas</span></div>
        <div><span className="big">{best ? String(best.evaluation!.score).replace(".", ",") : "—"}</span><br /><span className="mu">{best ? `melhor aderência: ${best.brand} ${best.model}` : "sem nota ainda"}</span></div>
      </div>
      {avg !== null && <span className="mu">Preço estimado médio das pesquisadas: <b>{brl(avg)}</b> (de {prices.length} com preço encontrado).</span>}
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
        {rows.map((x) => {
          const pr = x.specifications?.price;
          return (
            <li key={x.id}>
              <button className="btn ghost" onClick={() => onPick(x.id)} aria-current={x.id === current} style={{ width: "100%", justifyContent: "flex-start", gap: 12, textAlign: "left", height: "auto", padding: 8 }}>
                <RacketPhoto id={x.id} hasImage={!!x.image_storage_key} size={56} />
                <span style={{ flex: 1 }}><b>{x.brand} {x.model}</b><br /><span className="mu" style={{ fontSize: 13 }}>{new Date(x.created_at).toLocaleDateString("pt-BR")}{pr ? ` · ${pr.min_brl === pr.max_brl ? brl(pr.min_brl) : `${brl(pr.min_brl)} a ${brl(pr.max_brl)}`}` : ""}</span></span>
                <span>{typeof x.evaluation?.score === "number" ? `${String(x.evaluation.score).replace(".", ",")}/10` : "—"}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
