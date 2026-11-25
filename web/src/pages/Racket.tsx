import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { callFunction, ERROR_TEXT, uploadFile } from "../lib/api";
import { useRacket } from "../lib/queries";

const IMAGES = ["image/jpeg", "image/png", "image/webp"];
type Alt = { kind: "catalog"; brand: string; model: string; shape: string; balance: string; weight_grams: number | null; score: number } | { kind: "profile"; label: string };
type Ident = { brand: string | null; model: string | null; shape: string | null; balance: string | null; weight_grams: number | null; confidence: string; evidence: string | null };
type Spec = { brand: string; model: string; shape: string; balance: string; weight_grams: number | null };

export default function Racket() {
  const qc = useQueryClient();
  const saved = useRacket();
  const [f, setF] = useState({ brand: "", model: "", weight: "", shape: "gota", balance: "medio" });
  const [photo, setPhoto] = useState<File | null>(null);
  const [imageKey, setImageKey] = useState<string | null>(null);
  const [ai, setAi] = useState<{ confidence: string; evidence: string | null; catalog: boolean } | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [src, setSrc] = useState<{ url: string; name: string | null } | null>(null);
  const [lookupMsg, setLookupMsg] = useState("");

  useEffect(() => {
    const r = saved.data;
    if (r) setF({ brand: r.brand, model: r.model, weight: r.weight_grams ? String(r.weight_grams) : "", shape: r.shape, balance: r.balance });
  }, [saved.data?.id]);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => { setF({ ...f, [k]: e.target.value }); setError(""); };

  const identify = async () => {
    if (!photo) return;
    if (!IMAGES.includes(photo.type)) return setError(ERROR_TEXT.unsupported_image);
    setBusy(true); setError(""); setProgress(0);
    try {
      const up = await callFunction<{ imageKey: string; uploadUrl: string }>("racket-upload-url", { mimeType: photo.type, sizeBytes: photo.size });
      await uploadFile(up.uploadUrl, photo, setProgress).done;
      const r = await callFunction<{ imageKey: string; identification: Ident; catalogMatch: Spec | null }>("racket-identify", { imageKey: up.imageKey });
      const id = r.identification, c = r.catalogMatch;
      setImageKey(r.imageKey);
      setAi({ confidence: id.confidence, evidence: id.evidence, catalog: !!c });
      setF({
        brand: id.brand ?? f.brand, model: id.model ?? f.model,
        shape: c?.shape ?? id.shape ?? f.shape, balance: c?.balance ?? id.balance ?? f.balance,
        weight: String(c?.weight_grams ?? id.weight_grams ?? f.weight),
      });
    } catch (e) { setError(ERROR_TEXT[(e as { code?: string }).code ?? "internal"] ?? ERROR_TEXT.internal); }
    finally { setBusy(false); setProgress(null); }
  };

  const lookup = async () => {
    setBusy(true); setError(""); setLookupMsg(""); setSrc(null);
    try {
      const r = await callFunction<{ found: boolean; specs?: { shape: string | null; balance: string | null; weight_grams: number | null }; source?: { url: string; name: string | null } }>("racket-lookup", { brand: f.brand, model: f.model });
      if (!r.found || !r.specs) return setLookupMsg("Não encontrei especificações confiáveis para este modelo. Preencha manualmente.");
      setSrc(r.source ?? null);
      setF({ ...f, shape: r.specs.shape ?? f.shape, balance: r.specs.balance ?? f.balance, weight: r.specs.weight_grams ? String(r.specs.weight_grams) : f.weight });
    } catch (e) { setError(ERROR_TEXT[(e as { code?: string }).code ?? "internal"] ?? ERROR_TEXT.internal); }
    finally { setBusy(false); }
  };

  const save = async () => {
    const w = f.weight.trim() === "" ? null : Number(f.weight);
    if (!f.brand.trim() || !f.model.trim()) return setError("Informe marca e modelo.");
    if (w !== null && (!Number.isFinite(w) || w < 200 || w > 500)) return setError("Peso entre 200 e 500 g (ou deixe em branco).");
    setBusy(true); setError("");
    try {
      await callFunction("racket-save", {
        id: saved.data?.id, brand: f.brand, model: f.model, weight_grams: w, shape: f.shape, balance: f.balance,
        imageKey, source: ai ? "ai" : "manual", confidence: ai?.confidence, specSource: src?.url,
      });
      await qc.invalidateQueries({ queryKey: ["racket"] });
    } catch (e) { setError(ERROR_TEXT[(e as { code?: string }).code ?? "internal"] ?? ERROR_TEXT.internal); }
    finally { setBusy(false); }
  };

  const ev = saved.data?.evaluation as { score: number | null; reasons: string[]; alternatives: Alt[] } | null | undefined;
  return (
    <>
      <h1>Minha raquete</h1>
      <section className="card">
        <h2>1. Foto (opcional)</h2>
        <span className="mu">A IA sugere marca, modelo e formato só pelo que aparece na foto. Peso e equilíbrio quase nunca são visíveis, então você confirma tudo antes de salvar.</span>
        <div>
          <b style={{ fontSize: 14 }}>Foto da raquete</b>
          <div className="grid2" style={{ marginTop: 6 }}>
            <label className="btn ghost" style={{ cursor: busy ? "default" : "pointer" }}>Tirar foto
              <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" hidden disabled={busy} onChange={(e) => { setPhoto(e.target.files?.[0] ?? null); setError(""); e.target.value = ""; }} />
            </label>
            <label className="btn ghost" style={{ cursor: busy ? "default" : "pointer" }}>Escolher da galeria
              <input type="file" accept="image/jpeg,image/png,image/webp" hidden disabled={busy} onChange={(e) => { setPhoto(e.target.files?.[0] ?? null); setError(""); e.target.value = ""; }} />
            </label>
          </div>
          {photo && <span className="mu">Selecionada: {photo.name}</span>}
        </div>
        <button className="btn ghost" onClick={identify} disabled={!photo || busy}>{busy && progress !== null ? "Identificando…" : "Identificar pela foto"}</button>
        {progress !== null && <div className="bar" role="progressbar" aria-valuenow={Math.round(progress * 100)}><i style={{ width: `${progress * 100}%` }} /></div>}
        {ai && <span className="mu">Sugestão da IA (confiança {ai.confidence}){ai.evidence ? `: ${ai.evidence}` : ""}. {ai.catalog ? "Formato, equilíbrio e peso vieram do catálogo verificado. " : ""}Confira e corrija os campos antes de salvar.</span>}
      </section>
      <section className="card">
        <h2>2. Dados da raquete</h2>
        <label>Marca<input value={f.brand} maxLength={60} onChange={set("brand")} /></label>
        <label>Modelo<input value={f.model} maxLength={60} onChange={set("model")} /></label>
        <label>Peso em gramas (opcional)<input type="number" inputMode="numeric" value={f.weight} onChange={set("weight")} /></label>
        <label>Formato<select value={f.shape} onChange={set("shape")}><option value="redonda">Redonda</option><option value="gota">Gota</option><option value="diamante">Diamante</option></select></label>
        <label>Equilíbrio<select value={f.balance} onChange={set("balance")}><option value="baixo">Baixo</option><option value="medio">Médio</option><option value="alto">Alto</option></select></label>
        {error && <span className="er" role="alert">{error}</span>}
        <button className="btn ghost" onClick={lookup} disabled={busy || !f.brand.trim() || !f.model.trim()}>Buscar especificações na web</button>
        {lookupMsg && <span className="mu">{lookupMsg}</span>}
        {src && <span className="mu">Fonte: <a href={src.url} target="_blank" rel="noopener noreferrer">{src.name ?? src.url}</a>. Só preenchemos o que a página informa; confira antes de salvar.</span>}
        <button className="btn" onClick={save} disabled={busy}>{saved.data ? "Atualizar e reavaliar" : "Salvar e avaliar"}</button>
      </section>
      {saved.data && ev && (
        <section className="card">
          <h2>Compatibilidade com seu perfil</h2>
          {ev.score !== null ? <span className="big">{String(ev.score).replace(".", ",")}/10</span> : null}
          <ul>{ev.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
          <h2>Outras raquetes para o seu perfil</h2>
          <ul>{ev.alternatives.map((a, i) => <li key={i}>{a.kind === "catalog" ? `${a.brand} ${a.model} · ${a.shape} · equilíbrio ${a.balance}${a.weight_grams ? ` · ${a.weight_grams} g` : ""} (nota ${String(a.score).replace(".", ",")})` : a.label}</li>)}</ul>
          {ev.alternatives.some((a) => a.kind === "profile") && <span className="mu" style={{ fontSize: 13 }}>São perfis de características: modelos específicos só aparecem quando há um catálogo verificado cadastrado.</span>}
          <span className="mu" style={{ fontSize: 13 }}>A nota é uma estimativa por regras gerais; não garante desempenho nem previne lesões. Você também pode perguntar sobre a raquete ao Treinador.</span>
        </section>
      )}
    </>
  );
}
