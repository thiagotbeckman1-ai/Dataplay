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

const Chip = ({ children, warn }: { children: ReactNode; warn?: boolean }) => <span className={`chip${warn ? " warn" : ""}`}>{children}</span>;

export function DemoReport() {
  return (
    <AppScreen title="Relatório">
      <section className="card">
        <span className="mu" style={{ fontSize: 13 }}>Análise 3 · 12 min de jogo</span>
        <h2>Resumo</h2>
        <span>Boa leitura de jogo perto da rede e voleios firmes. O saque perde profundidade quando você acelera; a devolução de bolas altas chega atrasada.</span>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}><Chip>Distância 1,2 km</Chip><Chip>18 arrancadas</Chip><Chip warn>Velocidade do saque: não medida</Chip></div>
      </section>
      <section className="card">
        <h2>Por habilidade</h2>
        <SkillRadar rows={SKILLS} />
        <span className="mu" style={{ fontSize: 12 }}>Verde: pontos fortes · Âmbar: oportunidades</span>
      </section>
      <section className="card">
        <h2>Pontos fortes</h2>
        <ul><li>Voleio de forehand bem posicionado (aos 2:14)</li><li>Boa cobertura do meio da quadra com a dupla (aos 5:40)</li></ul>
        <h2>Para melhorar</h2>
        <ul><li>Saque curto quando você acelera o movimento (aos 3:02)</li><li>Devolução de bola alta chega atrasada (aos 7:18)</li></ul>
      </section>
    </AppScreen>
  );
}

export function DemoHeat() {
  return (
    <AppScreen title="Mapa de calor">
      <section className="card">
        <h2>Onde você jogou</h2>
        <HeatMap data={HEAT} />
        <span className="mu" style={{ fontSize: 13 }}>Quanto mais forte a cor, mais tempo você ficou ali. Calculado pelo rastreamento dos seus pés no vídeo.</span>
      </section>
      <section className="card">
        <h2>Tempo por zona</h2>
        <ZoneBars data={HEAT} />
      </section>
      <section className="card">
        <div className="kpis">
          <div className="kpi"><b>1,2 km</b><span>distância percorrida</span></div>
          <div className="kpi"><b>18</b><span>arrancadas</span></div>
        </div>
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

export function DemoShorts() {
  return (
    <AppScreen title="Shorts">
      <section className="card">
        <h2>Vídeo para as redes</h2>
        <div className="lp-short" aria-label="Exemplo de vídeo vertical de melhores momentos">
          <span className="lp-short-hook">O voleio que decidiu o ponto 🔥</span>
          <div className="lp-short-court" aria-hidden="true" />
          <span className="lp-short-tag">REPLAY · câmera lenta</span>
          <span className="lp-short-cap">Voleio de forehand · 2:14</span>
        </div>
        <span className="mu" style={{ fontSize: 13 }}>Vertical 1080×1920, com os melhores trechos da sua análise, narração e desfoque de quem está fora da quadra.</span>
        <div className="grid2"><button className="btn" disabled>Baixar</button><button className="btn ghost" disabled>Compartilhar</button></div>
      </section>
    </AppScreen>
  );
}

export function DemoEvolution() {
  const weeks = [42, 48, 46, 55, 61, 66];
  return (
    <AppScreen title="Evolução">
      <section className="card">
        <h2>Pontos fortes por análise</h2>
        <div className="chart" aria-label="Gráfico de evolução de exemplo">
          {weeks.map((v, i) => <div key={i} className="col"><i style={{ height: `${v}%`, background: "var(--grad)", borderRadius: 6 }} /></div>)}
        </div>
        <span className="mu" style={{ fontSize: 13 }}>Análises 1 a 6</span>
      </section>
      <section className="card">
        <h2>Meta</h2>
        <span>Passar mais tempo perto da rede: <b>45%</b> do tempo</span>
        <div className="bar"><i style={{ width: "78%" }} /></div>
        <span className="mu" style={{ fontSize: 13 }}>Você está em 35%. Faltam 10 pontos.</span>
      </section>
      <section className="card">
        <h2>Plano de treino da semana</h2>
        <label className="check"><input type="checkbox" checked readOnly /> 3 séries de voleio na rede</label>
        <label className="check"><input type="checkbox" readOnly /> 20 saques mirando o fundo</label>
        <span className="mu" style={{ fontSize: 13 }}>2 de 3 treinos feitos · lembrete às 18h</span>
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
