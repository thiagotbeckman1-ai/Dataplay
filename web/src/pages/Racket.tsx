import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { callFunction, ERROR_TEXT, uploadFile } from "../lib/api";
import { useRacket } from "../lib/queries";

const IMAGES = ["image/jpeg", "image/png", "image/webp"];
type Alt = { kind: "catalog"; brand: string; model: string; shape: string; balance: string; weight_grams: number | null; score: number } | { kind: "profile"; label: string };
type Price = { min_brl: number; max_brl: number; source: { url: string; name: string | null } };
const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const BAL: Record<string, string> = { baixo: "baixo", medio: "médio", alto: "alto" };

export default function Racket() {
  const qc = useQueryClient();
  const saved = useRacket();
  const [stage, setStage] = useState<"" | "upload" | "analyze">("");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [fix, setFix] = useState(false);
  const [f, setF] = useState({ brand: "", model: "" });
  const busy = stage !== "";
  const fail = (e: unknown) => setError(ERROR_TEXT[(e as { code?: string }).code ?? "internal"] ?? ERROR_TEXT.internal);
  const done = async () => { await qc.invalidateQueries({ queryKey: ["racket"] }); };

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
    try { await callFunction("racket-analyze", { id: saved.data?.id, brand: f.brand.trim(), model: f.model.trim() }); setFix(false); await done(); }
    catch (e) { fail(e); } finally { setStage(""); }
  };

  const r = saved.data;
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
            <h2>{r.brand} {r.model}</h2>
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
        </>
      )}
    </>
  );
}
