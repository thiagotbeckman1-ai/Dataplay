import { useMemo, useState } from "react";
import { useAdminUsage, useAnalysisCosts } from "../lib/queries";
import { MODEL_PRICES, estimateAnalysisTokens, pricePerCredit, tokenCostUsd, unitEconomics, type FrameGeometry } from "../lib/cost";

const brl = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? "–" : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 3, maximumFractionDigits: 3 });

function Num({ label, value, set, step = "any", hint }: { label: string; value: number; set: (n: number) => void; step?: string; hint?: string }) {
  return (
    <label>{label}
      <input inputMode="decimal" type="number" step={step} min="0" value={Number.isFinite(value) ? value : 0} onChange={(e) => set(Math.max(0, Number(e.target.value)))} />
      {hint && <span className="mu" style={{ fontSize: 12, fontWeight: 400 }}>{hint}</span>}
    </label>
  );
}

export default function Costs() {
  const usage = useAdminUsage(30, true);
  const costs = useAnalysisCosts();
  const real = useMemo(() => {
    const d = usage.data ?? [];
    const n = d.reduce((a, x) => a + Number(x.analyses), 0);
    if (!n) return null;
    return { n, input: d.reduce((a, x) => a + Number(x.input_tokens), 0) / n, output: d.reduce((a, x) => a + Number(x.output_tokens), 0) / n };
  }, [usage.data]);

  const [model, setModel] = useState("sonnet-5.5");
  const [geo, setGeo] = useState<FrameGeometry>("portrait");
  const [frames, setFrames] = useState(12);
  const [width, setWidth] = useState(768);
  const [overhead, setOverhead] = useState(1200);
  const [outTok, setOutTok] = useState(2000);
  const [useReal, setUseReal] = useState(true);
  const [coachIn, setCoachIn] = useState(3000);
  const [coachOut, setCoachOut] = useState(500);
  const [batch, setBatch] = useState(false);

  const [fx, setFx] = useState(5.5);
  const [price, setPrice] = useState(0);
  const [perMonth, setPerMonth] = useState(8);
  const [coachMonth, setCoachMonth] = useState(30);
  const [fail, setFail] = useState(5);
  const [retry, setRetry] = useState(5);
  const [payPct, setPayPct] = useState(0);
  const [payFix, setPayFix] = useState(0);
  const [tax, setTax] = useState(0);
  const [storage, setStorage] = useState(0);
  const [fixed, setFixed] = useState(0);
  const [margin, setMargin] = useState(60);

  const m = MODEL_PRICES.find((x) => x.id === model)!;
  const est = estimateAnalysisTokens({ frames, frameWidth: width, geometry: geo, promptOverheadTokens: overhead, outputTokens: outTok });
  const tokens = useReal && real ? { inputTokens: Math.round(real.input), outputTokens: Math.round(real.output) } : est;
  const analysisUsd = tokenCostUsd(tokens, m, batch);
  const coachUsd = tokenCostUsd({ inputTokens: coachIn, outputTokens: coachOut }, m, batch);
  const e = { usdToBrl: fx, analysisAiUsd: analysisUsd, coachMessageAiUsd: coachUsd, storageUsdPerAnalysis: storage, analysesPerMonth: perMonth, coachMessagesPerMonth: coachMonth, failureRate: fail / 100, retryRate: retry / 100, priceBrl: price, paymentPct: payPct / 100, paymentFixedBrl: payFix, taxPct: tax / 100, fixedMonthlyBrl: fixed, targetMargin: margin / 100 };
  const r = unitEconomics(e);
  const credits = costs.data?.find((c) => c.analysis_type === "video_analysis")?.credits ?? costs.data?.[0]?.credits ?? 1;
  const ppc = r.perAnalysis != null ? pricePerCredit(r.perAnalysis, credits, { paymentPct: e.paymentPct, taxPct: e.taxPct, targetMargin: e.targetMargin }) : null;
  const missing = [payPct === 0 && "taxa do gateway", tax === 0 && "impostos", storage === 0 && "custo de armazenamento"].filter(Boolean);

  return (
    <>
      <section className="card accent">
        <h2>Custo de IA por análise</h2>
        <span className="big" style={{ fontSize: 34 }}>{usd(analysisUsd)}</span>
        <span className="mu">≈ {brl(analysisUsd * fx)} por análise · {tokens.inputTokens.toLocaleString("pt-BR")} tokens de entrada, {tokens.outputTokens.toLocaleString("pt-BR")} de saída</span>
        <span className="mu" style={{ fontSize: 13 }}>Treinador: {usd(coachUsd)} por mensagem ({brl(coachUsd * fx)}).</span>
        {real ? <span className="chip" style={{ alignSelf: "flex-start" }}>{useReal ? `Médias reais de ${real.n} análises (30 dias)` : "Estimativa pelos parâmetros"}</span> : <span className="chip warn" style={{ alignSelf: "flex-start" }}>Sem uso real registrado ainda: estimativa</span>}
      </section>

      <section className="card">
        <h2>Parâmetros da IA</h2>
        <label>Modelo
          <select value={model} onChange={(e) => setModel(e.target.value)}>{MODEL_PRICES.map((x) => <option key={x.id} value={x.id}>{x.label} — US$ {x.inputPerMTok} / {x.outputPerMTok} por milhão</option>)}</select>
          <span className="mu" style={{ fontSize: 12, fontWeight: 400 }}>Preços oficiais conferidos em 24/11/2026. Confirme antes de decidir.</span>
        </label>
        <div className="grid2">
          <label>Formato do vídeo<select value={geo} onChange={(e) => setGeo(e.target.value as FrameGeometry)}><option value="portrait">Em pé (celular)</option><option value="landscape">Deitado</option></select></label>
          <Num label="Quadros por análise" value={frames} set={setFrames} step="1" />
          <Num label="Largura do quadro (px)" value={width} set={setWidth} step="1" />
          <Num label="Texto fixo (tokens)" value={overhead} set={setOverhead} step="1" hint="Estimativa do prompt" />
          <Num label="Saída (tokens)" value={outTok} set={setOutTok} step="1" hint="Estimativa" />
          <Num label="Treinador: entrada" value={coachIn} set={setCoachIn} step="1" />
          <Num label="Treinador: saída" value={coachOut} set={setCoachOut} step="1" />
        </div>
        <label style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><input type="checkbox" checked={useReal} onChange={(e) => setUseReal(e.target.checked)} style={{ minHeight: 0 }} />Usar médias reais quando houver</label>
        <label style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><input type="checkbox" checked={batch} onChange={(e) => setBatch(e.target.checked)} style={{ minHeight: 0 }} />Processamento em lote (−50%, resposta não imediata)</label>
      </section>

      <section className="card">
        <h2>Plano e margem</h2>
        <div className="grid2">
          <Num label="Preço do plano (R$/mês)" value={price} set={setPrice} />
          <Num label="Dólar (R$)" value={fx} set={setFx} hint="Valor de exemplo; ajuste" />
          <Num label="Análises/mês por assinante" value={perMonth} set={setPerMonth} />
          <Num label="Mensagens ao treinador/mês" value={coachMonth} set={setCoachMonth} />
          <Num label="Falhas (%)" value={fail} set={setFail} hint="Gastam IA, devolvem crédito" />
          <Num label="Reprocessos (%)" value={retry} set={setRetry} />
          <Num label="Taxa do gateway (%)" value={payPct} set={setPayPct} hint="Preencha com a taxa contratada" />
          <Num label="Taxa fixa (R$)" value={payFix} set={setPayFix} />
          <Num label="Impostos (%)" value={tax} set={setTax} />
          <Num label="Armazenamento (US$/análise)" value={storage} set={setStorage} hint="Preencha com o preço vigente" />
          <Num label="Infra fixa por assinante (R$)" value={fixed} set={setFixed} />
          <Num label="Margem bruta alvo (%)" value={margin} set={setMargin} />
        </div>
        {missing.length > 0 && <span className="chip warn" role="status">Sem {missing.join(", ")}: o resultado fica otimista.</span>}
      </section>

      <section className="card" aria-live="polite">
        <h2>Resultado por assinante</h2>
        <div className="row"><span>Custo de IA + armazenamento + fixo</span><b>{brl(r.costBrl)}</b></div>
        <div className="row"><span>Taxas e impostos</span><b>{brl(r.feesBrl)}</b></div>
        <div className="row"><span>Margem bruta</span><b style={{ color: r.gross >= 0 ? "var(--ok)" : "var(--danger)" }}>{brl(r.gross)} ({price > 0 ? `${Math.round(r.margin * 100)}%` : "–"})</b></div>
        <div className="row"><span>Custo por análise entregue</span><b>{brl(r.perAnalysis)}</b></div>
        <div className="row"><span>Preço mínimo do plano para {margin}% de margem</span><b>{r.minPrice == null ? "impossível" : brl(r.minPrice)}</b></div>
        <div className="row"><span>Preço mínimo por crédito ({credits} crédito{credits > 1 ? "s" : ""}/análise)</span><b>{brl(ppc)}</b></div>
        <span className="mu" style={{ fontSize: 12 }}>Contagem de tokens de imagem por regra de bolso (largura × altura ÷ 750); os números reais passam a valer assim que o worker registrar análises.</span>
      </section>
    </>
  );
}
