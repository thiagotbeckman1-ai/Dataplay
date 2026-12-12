// Relatório da análise em PDF, gerado no próprio aparelho (funciona no app instalado, onde "imprimir" não existe).
// jsPDF é carregado só quando a pessoa toca no botão, para não pesar no app.
import { peakIndex, reportChecks } from "./report";
import { zoneShares, type HeatGrid } from "./zones";
import { mmss as clock, poseChecks, poseMoments, SKILL_NAME } from "./pose";

type Metric = { status?: string; value?: string | number; data?: unknown; label?: string };
export type ReportInput = {
  title: string; date: string; summary?: string | null;
  strengths?: unknown; improvements?: unknown; exercises?: unknown;
  metrics: Record<string, Metric | undefined>;
};

const BRAND: [number, number, number] = [139, 92, 246], PINK: [number, number, number] = [225, 29, 72];
const INK: [number, number, number] = [22, 27, 42], MUTED: [number, number, number] = [91, 102, 122], LINE: [number, number, number] = [213, 219, 232];
const OK: [number, number, number] = [5, 150, 105], WARN: [number, number, number] = [217, 119, 6];

// As fontes padrão do PDF só têm o alfabeto latino: troca símbolos e remove emojis.
const ALLOWED = /[ -~ -ÿ–—‘’“”•…]/;
export function pdfText(s: string): string {
  return [...s.replace(/≥/g, ">=").replace(/≤/g, "<=").replace(/−/g, "-").replace(/→/g, "->").replace(/✓/g, "")]
    .filter((c) => ALLOWED.test(c)).join("").replace(/\s+/g, " ").trim();
}
const mmss = (n: number) => `${Math.floor(n / 60)}:${String(Math.round(n % 60)).padStart(2, "0")}`;
const br = (v: number, d = 1) => v.toFixed(d).replace(".", ",");
export function itemText(x: unknown): string {
  if (typeof x === "string") return x;
  if (x && typeof x === "object") {
    const o = x as { text?: string; title?: string; description?: string; evidence_timestamps?: number[] };
    const head = [o.text ?? o.title, o.description].filter(Boolean).join(" — ");
    return [head, o.evidence_timestamps?.length ? `(${o.evidence_timestamps.map(mmss).join(", ")})` : ""].filter(Boolean).join(" ");
  }
  return "";
}
/** Redesenha a foto num canvas: garante um JPEG que o gerador de PDF lê e informa o tamanho. Fora do navegador, devolve null. */
function normalizeJpeg(src: string): Promise<{ url: string; w: number; h: number } | null> {
  if (typeof document === "undefined" || typeof Image === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const im = new Image();
    im.onload = () => {
      try {
        const c = document.createElement("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight;
        c.getContext("2d")!.drawImage(im, 0, 0);
        resolve({ url: c.toDataURL("image/jpeg", 0.85), w: c.width, h: c.height });
      } catch { resolve(null); }
    };
    im.onerror = () => resolve(null);
    im.src = src;
  });
}
const calc = (m?: Metric) => (m?.status === "calculated" ? m : undefined);
const dnum = (m: Metric | undefined, k: string) => { const v = (calc(m)?.data as Record<string, unknown> | undefined)?.[k]; return typeof v === "number" ? v : null; };

export async function buildReportPdf(r: ReportInput): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = 210, M = 16, CW = W - 2 * M, BOTTOM = 280;
  let y = 0;

  const color = (c: [number, number, number]) => doc.setTextColor(c[0], c[1], c[2]);
  const fill = (c: [number, number, number]) => doc.setFillColor(c[0], c[1], c[2]);
  const footer = () => {
    doc.setFont("helvetica", "normal"); doc.setFontSize(8); color(MUTED);
    doc.text("DataPlay · dataplay.ia.br · Valores de movimento medidos pelo rastreamento do jogador marcado; análise escrita gerada por IA.", M, 290);
  };
  const ensure = (h: number) => { if (y + h > BOTTOM) { footer(); doc.addPage(); y = M; } };
  const heading = (t: string) => { ensure(14); y += 4; doc.setFont("helvetica", "bold"); doc.setFontSize(13); color(INK); doc.text(pdfText(t), M, y); y += 2; doc.setDrawColor(LINE[0], LINE[1], LINE[2]); doc.line(M, y, W - M, y); y += 5; };
  const para = (t: string, size = 10, c = INK, indent = 0) => {
    doc.setFont("helvetica", "normal"); doc.setFontSize(size); color(c);
    for (const ln of doc.splitTextToSize(pdfText(t), CW - indent) as string[]) { ensure(size * 0.45); doc.text(ln, M + indent, y); y += size * 0.45; }
  };
  const bullets = (items: unknown, max = 6) => {
    const arr = (Array.isArray(items) ? items : []).map(itemText).filter(Boolean).slice(0, max);
    for (const t of arr) { ensure(6); doc.setFont("helvetica", "normal"); doc.setFontSize(10); color(BRAND); doc.text("•", M, y); para(t, 10, INK, 4); y += 1.5; }
    return arr.length;
  };

  // Cabeçalho
  fill(BRAND); doc.rect(0, 0, W, 26, "F"); fill(PINK); doc.rect(0, 26, W, 1.2, "F");
  doc.setFont("helvetica", "bold"); doc.setFontSize(20); doc.setTextColor(255, 255, 255); doc.text("DataPlay", M, 15);
  doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.text(pdfText(`Relatório de análise · ${r.date}`), M, 21);
  y = 38;
  doc.setFont("helvetica", "bold"); doc.setFontSize(16); color(INK);
  for (const ln of doc.splitTextToSize(pdfText(r.title), CW) as string[]) { doc.text(ln, M, y); y += 7; }
  if (r.summary) { y += 1; para(r.summary, 10.5); }

  // Números principais
  const m = r.metrics;
  const kpis: [string, string][] = [];
  const dist = calc(m.distance_m); if (dist) { const v = Number(dist.value); kpis.push([v >= 1000 ? `${br(v / 1000, 2)} km` : `${Math.round(v)} m`, "distância percorrida"]); }
  const spr = calc(m.sprints); if (spr) kpis.push([String(spr.value), "arrancadas (>= 3 m/s)"]);
  const drop = dnum(m.performance_drop, "pct"); if (drop !== null) kpis.push([`${drop > 0 ? "-" : drop < 0 ? "+" : ""}${Math.abs(drop)}%`, "velocidade no fim x início"]);
  const rec = dnum(m.recovery_time, "median_s"); if (rec !== null) kpis.push([`${br(rec)} s`, "volta à posição base"]);
  const hi = dnum(m.high_intensity_share, "pct"); if (hi !== null) kpis.push([`${hi}%`, "tempo em deslocamento forte"]);
  if (kpis.length) {
    heading("Números da partida");
    const per = Math.min(kpis.length, 3), bw = (CW - (per - 1) * 4) / per, bh = 18;
    kpis.forEach(([v, l], i) => {
      if (i % per === 0) ensure(bh + 4);
      const x = M + (i % per) * (bw + 4);
      fill([243, 244, 248]); doc.roundedRect(x, y, bw, bh, 3, 3, "F");
      doc.setFont("helvetica", "bold"); doc.setFontSize(15); color(INK); doc.text(pdfText(v), x + 4, y + 8);
      doc.setFont("helvetica", "normal"); doc.setFontSize(8); color(MUTED); doc.text(pdfText(l), x + 4, y + 14);
      if (i % per === per - 1 || i === kpis.length - 1) y += bh + 4;
    });
  }

  // Curva de intensidade
  const tl = calc(m.intensity_timeline)?.data as { bucket_s: number; speeds: (number | null)[] } | undefined;
  if (tl?.speeds?.length) {
    heading("Intensidade ao longo do jogo");
    ensure(44);
    const h = 32, n = tl.speeds.length, slot = CW / n, bw = Math.max(0.8, slot - 0.8);
    const max = Math.max(0.5, ...tl.speeds.map((v) => v ?? 0)), peak = peakIndex(tl.speeds), base = y + h;
    doc.setDrawColor(LINE[0], LINE[1], LINE[2]); doc.line(M, base, W - M, base);
    tl.speeds.forEach((v, i) => {
      if (v === null) return;
      const bh = Math.max(0.6, (v / max) * (h - 4));
      fill(i === peak ? PINK : BRAND); doc.rect(M + i * slot + (slot - bw) / 2, base - bh, bw, bh, "F");
    });
    doc.setFontSize(8); color(MUTED);
    doc.text("0:00", M, base + 4); doc.text(mmss(n * tl.bucket_s), W - M, base + 4, { align: "right" });
    doc.text(pdfText(`pico ${peak >= 0 ? br(tl.speeds[peak] as number, 2) : "-"} m/s · velocidade média a cada ${tl.bucket_s} s`), M + CW / 2, base + 4, { align: "center" });
    y = base + 9;
  }

  // Checklist
  const checks = reportChecks(m);
  if (checks.length) {
    heading("Checklist");
    for (const c of checks) {
      doc.setFontSize(9.5);
      const lines = doc.splitTextToSize(pdfText(c.detail), CW - 8) as string[];
      const bh = 9 + lines.length * 4.2;
      ensure(bh + 3);
      fill([246, 247, 250]); doc.roundedRect(M, y, CW, bh, 2, 2, "F");
      fill(c.ok ? OK : WARN); doc.rect(M, y, 1.6, bh, "F");
      doc.setFont("helvetica", "bold"); doc.setFontSize(8); color(c.ok ? OK : WARN); doc.text(c.ok ? "BOM" : "ATENÇÃO", M + 5, y + 4.5);
      doc.setFontSize(10.5); color(INK); doc.text(pdfText(c.title), M + 5 + (c.ok ? 10 : 18), y + 4.5);
      doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); color(MUTED);
      lines.forEach((ln, k) => doc.text(ln, M + 5, y + 9.5 + k * 4.2));
      y += bh + 3;
    }
  }

  // Técnica do corpo: foto do lance com o esqueleto, medidas e checklist
  const poses = poseMoments(m.pose_moments);
  if (poses.length) {
    heading("Técnica do corpo");
    const iw = 38;
    for (const pm of poses) {
      const lines: { t: string; c: [number, number, number]; b?: boolean }[] = [
        { t: `${SKILL_NAME[pm.skill] ?? "Lance"} · ${clock(pm.t)} · ${pm.label}`, c: INK, b: true },
        ...(pm.knee_flex_deg !== null ? [{ t: `Flexão do joelho: ${pm.knee_flex_deg}°`, c: MUTED }] : []),
        ...(pm.arm_ext_deg !== null ? [{ t: `Cotovelo no ponto mais alto: ${pm.arm_ext_deg}°`, c: MUTED }] : []),
        ...(pm.contact_above_head !== null ? [{ t: `Contato acima da cabeça: ${pm.contact_above_head ? "sim" : "não"}`, c: MUTED }] : []),
        ...poseChecks(pm).map((c) => ({ t: `${c.ok ? "BOM" : "ATENÇÃO"} · ${c.title}`, c: c.ok ? OK : WARN, b: true })),
      ];
      const img = pm.image ? await normalizeJpeg(pm.image) : null;
      const ih = img ? (iw * img.h) / img.w : 0;
      const block = Math.max(ih, lines.length * 5.2) + 5;
      ensure(block);
      if (img) { try { doc.addImage(img.url, "JPEG", M, y, iw, ih); } catch { /* foto fica de fora; o texto segue */ } }
      const tx = ih ? M + iw + 5 : M;
      lines.forEach((l, k) => { doc.setFont("helvetica", l.b ? "bold" : "normal"); doc.setFontSize(k === 0 ? 10.5 : 9.5); color(l.c); doc.text(pdfText(l.t), tx, y + 4 + k * 5.2, { maxWidth: W - M - tx }); });
      y += block;
    }
    para("Ângulos estimados por um modelo de pose a partir de uma única câmera; use para acompanhar sua evolução.", 8.5, MUTED);
  }

  // Onde ficou
  const heat = calc(m.court_heatmap)?.data as HeatGrid | undefined;
  const z = zoneShares(heat);
  if (z) {
    heading("Onde você ficou");
    const row = (label: string, pct: number) => {
      ensure(6);
      doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); color(INK); doc.text(label, M, y + 3);
      fill([236, 239, 246]); doc.roundedRect(M + 24, y, CW - 40, 3.6, 1.8, 1.8, "F");
      if (pct > 0) { fill(BRAND); doc.roundedRect(M + 24, y, Math.max(3.6, ((CW - 40) * pct) / 100), 3.6, 1.8, 1.8, "F"); }
      doc.setFont("helvetica", "bold"); doc.text(`${pct}%`, W - M, y + 3, { align: "right" });
      y += 6;
    };
    row("Rede", z.depth.rede); row("Meio", z.depth.meio); row("Fundo", z.depth.fundo); y += 2;
    row("Esquerda", z.lateral.esquerda); row("Centro", z.lateral.centro); row("Direita", z.lateral.direita);
  }

  heading("Pontos fortes"); if (!bullets(r.strengths)) para("Sem registros nesta análise.", 10, MUTED);
  heading("Oportunidades de evolução"); if (!bullets(r.improvements)) para("Sem registros nesta análise.", 10, MUTED);
  if (Array.isArray(r.exercises) && r.exercises.length) { heading("Exercícios recomendados"); bullets(r.exercises, 5); }

  footer();
  return doc.output("blob");
}

/** Abre o compartilhamento do celular com o PDF (WhatsApp, Arquivos…); sem suporte, baixa o arquivo. */
export async function shareOrDownload(blob: Blob, name: string): Promise<"shared" | "downloaded" | "cancelled"> {
  const file = new File([blob], name, { type: "application/pdf" });
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], title: name }); return "shared"; }
    catch (e) { if ((e as Error)?.name === "AbortError") return "cancelled"; }
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return "downloaded";
}
