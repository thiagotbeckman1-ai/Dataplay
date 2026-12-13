/**
 * Telas de demonstração da página inicial. Usam os MESMOS componentes do app (mapa de calor, radar, zonas)
 * com dados fictícios, para mostrar o DataPlay como ele é sem expor dados de ninguém.
 */
import type { ReactNode } from "react";
import HeatMap, { type HeatData } from "../components/HeatMap";
import ZoneBars from "../components/ZoneBars";
import { SkillRadar } from "../components/SkillRadar";
import { SKILL_LABEL, type SkillRow } from "../lib/skills";

/** Mapa de calor fictício: quadra 16 x 8 m em células de 0,5 m (16 colunas x 32 linhas), jogador na metade da câmera (linhas 0 a 15). */
function demoHeat(): HeatData {
  const cols = 16, rows = 32;
  const blobs = [
    { r: 12, c: 5, s: 2.2, w: 9 }, // perto da rede, lado esquerdo
    { r: 10, c: 8, s: 2.6, w: 6 },
    { r: 3, c: 6, s: 2.4, w: 7 }, // fundo de quadra
    { r: 4, c: 10, s: 2, w: 4 },
  ];
  const seconds = Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => {
    if (r >= 16) return 0; // linha 0 = fundo do lado da câmera; 16 = rede
    const v = blobs.reduce((a, b) => a + b.w * Math.exp(-((r - b.r) ** 2 + (c - b.c) ** 2) / (2 * b.s * b.s)), 0);
    return Math.round(v * 10) / 10;
  }));
  return { cols, rows, cell_m: 0.5, seconds };
}
export const HEAT = demoHeat();

const SKILLS: SkillRow[] = [
  ["saque", 2, 1], ["devolucao", 1, 2], ["voleio", 3, 1], ["smash", 1, 1], ["defesa", 1, 2], ["posicionamento", 2, 2], ["deslocamento", 2, 1],
].map(([skill, strengths, improvements]) => ({ skill: skill as string, label: SKILL_LABEL[skill as string], strengths: strengths as number, improvements: improvements as number }));

/** Moldura de tela do app (topo + conteúdo rolável), igual ao visual do PWA. */
export function AppScreen({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="lp-screen">
      <div className="lp-screen-top"><img src="/icons/logo-ball.png" alt="" width={22} height={22} /><b>DataPlay</b><span className="mu">{title}</span></div>
      <div className="lp-screen-body">{children}</div>
    </div>
  );
}


export function DemoReport() {
  return (
    <AppScreen title="Relatório">
      <section className="card">
        <h2>Análise 3</h2>
        <b style={{ color: "var(--brand)" }}>Concluída</b>
      </section>
      <section className="card">
        <h2>Resumo</h2>
        <span>Boa leitura de jogo perto da rede e voleios firmes. O saque perde profundidade quando você acelera; a devolução de bolas altas chega atrasada.</span>
        <SkillRadar rows={SKILLS} />
      </section>
      <section className="card">
        <b>Ver análise completa, com os segundos apontados</b>
        <h2>Pontos fortes</h2>
        <ul><li>Voleio de forehand bem posicionado (2:14)</li><li>Boa cobertura do meio da quadra com a dupla (5:40)</li></ul>
        <h2>Oportunidades de evolução</h2>
        <ul><li>Saque curto quando você acelera o movimento (3:02)</li><li>Devolução de bola alta chega atrasada (7:18)</li></ul>
        <h2>Exercícios recomendados</h2>
        <ul><li>Saque com 70% da força mirando o fundo</li></ul>
      </section>
    </AppScreen>
  );
}

export function DemoHeat() {
  return (
    <AppScreen title="Mapa de calor">
      <section className="card">
        <h2>Mapa de calor</h2>
        <HeatMap data={HEAT} />
        <div className="kpis">
          <div className="kpi"><b>1,24 km</b><span>distância percorrida (trechos rastreados)</span></div>
          <div className="kpi"><b>18</b><span>arrancadas (≥ 3 m/s)</span></div>
        </div>
        <ZoneBars data={HEAT} />
        <span className="mu" style={{ fontSize: 13 }}>690s rastreados (96% do vídeo). Quanto mais forte a cor, mais tempo você ficou ali. Posições estimadas pelos pés, a partir da marcação da quadra.</span>
      </section>
    </AppScreen>
  );
}

export function DemoCoach() {
  return (
    <AppScreen title="Treinador">
      <section className="card chat">
        <h2>Treinador virtual</h2>
        <div className="bb user">Como melhoro meu saque? Na última análise ele ficou curto.</div>
        <div className="bb assistant">Na sua <b>Análise 3</b> o saque perdeu profundidade quando você acelerou o braço. Três exercícios para esta semana:
          <ol style={{ margin: "6px 0 0", paddingLeft: 18 }}><li>10 saques mirando o fundo, só com 70% da força.</li><li>Lançamento da bola sempre no mesmo ponto, à frente do corpo.</li><li>Grave 1 minuto de saques e envie de novo para comparar.</li></ol>
        </div>
        <div className="bb user">E para a devolução de bola alta?</div>
        <div className="bb assistant">Recue um passo antes do quique e prepare a raquete mais cedo…</div>
        <div className="send"><input disabled placeholder="Digite ou use o 🎤 do teclado" aria-label="Exemplo de campo de mensagem" /><button className="btn" disabled>Enviar</button></div>
      </section>
    </AppScreen>
  );
}

export function DemoRacket() {
  return (
    <AppScreen title="Raquete">
      <section className="card">
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <div className="lp-racket" aria-hidden="true">🎾</div>
          <div><h2>Raquete identificada pela foto</h2><span className="mu" style={{ fontSize: 13 }}>Marca e modelo lidos na foto</span></div>
        </div>
        <span>Formato: gota · Equilíbrio: médio · Peso: 340 g</span>
        <span>Preço estimado: <b>R$ 900 a R$ 1.100</b> <span className="mu">(fonte da loja informada)</span></span>
      </section>
      <section className="card">
        <h2>Aderência ao seu perfil</h2>
        <span className="big">8,5/10</span>
        <ul><li>Formato gota equilibra controle e potência.</li><li>Equilíbrio médio combina com o seu nível intermediário.</li></ul>
        <span className="mu" style={{ fontSize: 12 }}>Exemplo ilustrativo. A nota é uma estimativa por regras gerais e pelo seu perfil.</span>
      </section>
    </AppScreen>
  );
}

/** Esqueleto ilustrativo (saque, braço no alto). */
function PoseArt({ h = 150 }: { h?: number }) {
  const P: Record<string, [number, number]> = { n: [50, 18], ls: [38, 34], rs: [62, 34], le: [32, 52], lw: [36, 68], re: [68, 18], rw: [72, 2], lh: [42, 66], rh: [58, 66], lk: [38, 88], rk: [62, 86], la: [40, 110], ra: [60, 110] };
  const L = [["ls", "rs"], ["ls", "le"], ["le", "lw"], ["rs", "re"], ["re", "rw"], ["ls", "lh"], ["rs", "rh"], ["lh", "rh"], ["lh", "lk"], ["lk", "la"], ["rh", "rk"], ["rk", "ra"]];
  return (
    <svg viewBox="0 -4 100 118" height={h} role="img" aria-label="Esqueleto do corpo no saque">
      <rect x="0" y="-4" width="100" height="118" rx="8" fill="#c88a3e" opacity=".35" />
      <circle cx="50" cy="16" r="7" fill="none" stroke="#4ade80" strokeWidth="3" />
      {L.map(([a, b]) => <line key={a + b} x1={P[a][0]} y1={P[a][1]} x2={P[b][0]} y2={P[b][1]} stroke="#4ade80" strokeWidth="3.5" strokeLinecap="round" />)}
      {Object.entries(P).filter(([k]) => k !== "n").map(([k, [x, y]]) => <circle key={k} cx={x} cy={y} r="2.6" fill="#fff" />)}
    </svg>
  );
}

export function DemoPose() {
  return (
    <AppScreen title="Técnica do corpo">
      <section className="card">
        <h2>Técnica do corpo (esqueleto)</h2>
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <PoseArt h={170} />
          <div style={{ display: "grid", gap: 4 }}>
            <b>Saque · 0:32</b>
            <span><b>34°</b> <span className="mu">flexão do joelho</span></span>
            <span><b>171°</b> <span className="mu">cotovelo no ponto mais alto</span></span>
            <span><b>Sim</b> <span className="mu">contato acima da cabeça</span></span>
          </div>
        </div>
        <span className="mu" style={{ fontSize: 12 }}>Exemplo ilustrativo. Ângulos estimados a partir de uma única câmera.</span>
      </section>
    </AppScreen>
  );
}

/** Mini gráfico de linha, como o Spark da tela Evolução. */
function Spark({ values }: { values: number[] }) {
  const w = 70, h = 24, max = 100;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - (v / max) * h}`).join(" ");
  return <svg width={w} height={h} aria-hidden="true"><polyline points={pts} fill="none" stroke="var(--link)" strokeWidth={2} /></svg>;
}

export function DemoEvolution() {
  const rows = [
    { label: "Voleio", trend: "↗ melhorou (+25 pontos)", color: "var(--ok)", pts: [40, 50, 65] },
    { label: "Saque", trend: "→ estável", color: "var(--muted)", pts: [50, 45, 55] },
    { label: "Devolução", trend: "↘ caiu (−20 pontos)", color: "var(--ball)", pts: [60, 50, 40] },
  ];
  return (
    <AppScreen title="Evolução">
      <section className="card">
        <h2>Por habilidade</h2>
        <span className="mu" style={{ fontSize: 12 }}>Parcela de pontos fortes entre o que a IA observou em cada vídeo.</span>
        {rows.map((r) => (
          <div key={r.label} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 4, alignItems: "center" }}>
            <div><b>{r.label}</b> <span style={{ color: r.color, fontSize: 13 }}>{r.trend}</span></div>
            <Spark values={r.pts} />
          </div>
        ))}
      </section>
      <section className="card">
        <h2>Posição medida em quadra</h2>
        <table style={{ width: "100%", fontSize: 13, borderCollapse: "collapse" }}>
          <thead><tr className="mu" style={{ textAlign: "left" }}><th>Vídeo</th><th>Rede</th><th>Meio</th><th>Fundo</th></tr></thead>
          <tbody><tr><td>Análise 1</td><td>28%</td><td>30%</td><td>42%</td></tr><tr><td>Análise 2</td><td>33%</td><td>31%</td><td>36%</td></tr><tr><td>Análise 3</td><td>41%</td><td>29%</td><td>30%</td></tr></tbody>
        </table>
      </section>
      <section className="card">
        <h2>Suas metas</h2>
        <b>Tempo na rede: pelo menos 50%</b>
        <div className="bar"><i style={{ width: "82%" }} /></div>
        <span className="mu" style={{ fontSize: 13 }}>Última medição: 41% · 82% do caminho</span>
      </section>
      <section className="card">
        <h2>Treino · esta semana</h2>
        <span>2 de 3 treinos feitos</span>
        <span className="mu" style={{ fontSize: 13 }}>Lembrete às 18h se a semana atrasar.</span>
      </section>
    </AppScreen>
  );
}

export const PLANS = [
  { name: "Gratuito", price: "R$ 0", note: "para começar", items: ["2 créditos de boas-vindas", "Vídeos até 5 min", "5 mensagens por dia com o treinador"] },
  { name: "Pro", price: "R$ 29,90", per: "/mês", note: "para quem treina toda semana", items: ["20 créditos por mês", "Vídeos até 15 min", "20 mensagens por dia com o treinador"], hot: true },
  { name: "Day Use", price: "R$ 9,90", note: "para o dia de torneio", items: ["5 créditos válidos por 24 h", "Vídeos até 15 min", "Não é assinatura"] },
  { name: "Pacotes", price: "a partir de R$ 14,90", note: "pague só quando usar", items: ["5, 15 ou 40 créditos", "Válidos por 12 meses", "Pagamento único"] },
];

/** Raquete de beach tennis desenhada (face sólida com furos, coração vazado e cabo), no lugar de um ícone. */
function RacketArt() {
  const holes: [number, number][] = [];
  for (let r = 0; r < 6; r++) for (let c = 0; c < 5; c++) {
    const x = 34 + c * 13 + (r % 2 ? 6.5 : 0), y = 26 + r * 12;
    if (Math.hypot((x - 60) / 38, (y - 56) / 44) < 0.82) holes.push([x, y]);
  }
  return (
    <svg viewBox="0 0 120 170" width={74} height={105} aria-hidden="true">
      <defs>
        <linearGradient id="rk-face" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#8b5cf6" /><stop offset="1" stopColor="#e11d48" /></linearGradient>
        <linearGradient id="rk-grip" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#1f2937" /><stop offset=".5" stopColor="#374151" /><stop offset="1" stopColor="#111827" /></linearGradient>
      </defs>
      <ellipse cx="60" cy="58" rx="46" ry="54" fill="url(#rk-face)" stroke="#f59e0b" strokeWidth="3" />
      {holes.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2.6" fill="rgba(0,0,0,.35)" />)}
      <path d="M44 104 Q60 126 76 104 L70 124 Q60 132 50 124 Z" fill="url(#rk-face)" />
      <path d="M53 112 Q60 120 67 112 L64 120 Q60 123 56 120 Z" fill="rgba(0,0,0,.35)" />
      <rect x="51" y="124" width="18" height="40" rx="6" fill="url(#rk-grip)" />
      {[132, 140, 148, 156].map((y) => <line key={y} x1="51" y1={y} x2="69" y2={y - 4} stroke="#4b5563" strokeWidth="1.5" />)}
      <circle cx="98" cy="26" r="11" fill="#d9f99d" stroke="#a3e635" strokeWidth="1.5" />
      <path d="M89 20 Q98 26 89 33 M107 19 Q98 26 107 33" fill="none" stroke="#fff" strokeWidth="1.4" />
    </svg>
  );
}

/** Miniatura real de cada recurso para os cartões da página inicial (componentes do app com dados de demonstração). */
export function FeatureThumb({ kind }: { kind: "analise" | "calor" | "treinador" | "raquete" | "esqueleto" | "evolucao" }) {
  if (kind === "analise") return <div className="lp-thumb lp-thumb-radar"><SkillRadar rows={SKILLS} /></div>;
  if (kind === "calor") return (
    <div className="lp-thumb lp-thumb-heat">
      <HeatMap data={HEAT} />
      <div className="lp-thumb-kpis"><b>1,24 km</b><span>distância</span><b>18</b><span>arrancadas</span></div>
    </div>
  );
  if (kind === "treinador") return (
    <div className="lp-thumb lp-thumb-chat">
      <div className="bb user">Como melhoro meu saque?</div>
      <div className="bb assistant">Na sua <b>Análise 3</b> o saque perdeu profundidade. Tente 10 saques mirando o fundo…</div>
    </div>
  );
  if (kind === "raquete") return (
    <div className="lp-thumb lp-thumb-racket"><RacketArt /><div><span className="big">8,5</span><span className="mu">/10 de aderência</span><span className="chip">Gota · equilíbrio médio</span></div></div>
  );
  if (kind === "esqueleto") return (
    <div className="lp-thumb lp-thumb-racket"><PoseArt h={128} /><div><span className="big">171°</span><span className="mu">cotovelo no saque</span><span className="chip">Joelhos flexionados</span></div></div>
  );
  return (
    <div className="lp-thumb lp-thumb-evo">
      {[["Voleio", "↗ +25", "var(--ok)", [40, 50, 65]], ["Saque", "→ estável", "var(--muted)", [50, 45, 55]], ["Devolução", "↘ −20", "var(--ball)", [60, 50, 40]]].map(([l, t, c, p]) => (
        <div key={l as string} className="lp-thumb-row"><b>{l as string}</b><span style={{ color: c as string }}>{t as string}</span><Spark values={p as number[]} /></div>
      ))}
      <div className="bar" aria-hidden="true"><i style={{ width: "82%" }} /></div>
      <span className="mu" style={{ fontSize: 11 }}>Meta: tempo na rede 50% · 82% do caminho</span>
    </div>
  );
}
