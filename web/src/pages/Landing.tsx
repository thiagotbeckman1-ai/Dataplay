import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import InstallCard from "../components/InstallCard";
import { DemoCoach, DemoEvolution, DemoHeat, DemoRacket, DemoPose, DemoReport, PLANS, FeatureThumb } from "../landing/demos";
import "../landing/landing.css";

const FEATURES: { kind: Parameters<typeof FeatureThumb>[0]["kind"]; title: string; text: string }[] = [
  { kind: "analise", title: "Análise do seu jogo por IA", text: "Envie o vídeo da partida e receba pontos fortes, o que melhorar e exercícios, com o segundo exato de cada lance." },
  { kind: "calor", title: "Mapa de calor e distância", text: "Marque os cantos da quadra e veja onde você passou o tempo, quanto correu e quantas arrancadas deu." },
  { kind: "treinador", title: "Treinador virtual", text: "Tire dúvidas sobre técnica, tática e treino. Ele conhece suas análises e não inventa números." },
  { kind: "raquete", title: "Raquete por foto", text: "Fotografe sua raquete: identificamos o modelo, o preço estimado e se ela combina com o seu perfil." },
  { kind: "esqueleto", title: "Técnica do corpo", text: "Nos lances apontados pela IA, o esqueleto mostra a flexão dos joelhos, o braço no saque e o ponto de contato." },
  { kind: "evolucao", title: "Evolução, metas e treino", text: "Acompanhe a evolução entre análises, defina metas e siga um plano semanal com lembretes." },
];

const TABS: { id: string; label: string; text: string; screen: () => JSX.Element }[] = [
  { id: "relatorio", label: "Relatório", text: "Resumo do jogo, radar por habilidade e os lances com o segundo do vídeo para você conferir.", screen: DemoReport },
  { id: "calor", label: "Mapa de calor", text: "Onde você ficou na quadra, tempo por zona, distância e arrancadas, calculados pelo rastreamento.", screen: DemoHeat },
  { id: "treinador", label: "Treinador", text: "Converse sobre o seu jogo. Fale a pergunta pelo microfone do teclado ou digite.", screen: DemoCoach },
  { id: "raquete", label: "Raquete", text: "Uma foto basta: modelo, especificações, preço estimado e nota de aderência ao seu perfil.", screen: DemoRacket },
  { id: "esqueleto", label: "Técnica do corpo", text: "Foto do lance com o esqueleto desenhado, ângulos do joelho e do braço e um checklist do que está bom.", screen: DemoPose },
  { id: "evolucao", label: "Evolução e treino", text: "Compare as análises, acompanhe metas e marque os treinos da semana.", screen: DemoEvolution },
];

const STEPS = [
  { n: "1", t: "Grave", d: "Celular parado, a quadra inteira no quadro. Pode ser jogo ou treino." },
  { n: "2", t: "Envie", d: "Escolha o vídeo, marque os 4 cantos da quadra e toque em você. Leva menos de um minuto." },
  { n: "3", t: "Receba", d: "Em poucos minutos chega o aviso: relatório, mapa de calor e dicas do treinador." },
];

const FAQ: { q: string; a: ReactNode }[] = [
  { q: "O que o DataPlay mede e o que ele não mede?", a: "Mede posição, distância, arrancadas e tempo por zona quando você marca a quadra, e a IA descreve técnica e tática a partir de quadros do vídeo. Ainda não medimos a velocidade do saque nem contamos golpes: quando algo não é medido, o app mostra \"indisponível\" em vez de inventar." },
  { q: "Quem pode ver os meus vídeos?", a: "Só você. Os vídeos ficam num armazenamento privado, são apagados automaticamente depois de 30 dias e você pode apagar uma análise quando quiser." },
  { q: "Preciso instalar alguma coisa?", a: "Não. O DataPlay funciona no navegador e pode ser instalado na tela inicial do celular, como um app." },
  { q: "Como funciona o pagamento?", a: "Você começa grátis com 2 créditos. Depois escolhe assinar o Pro, comprar um pacote de créditos ou um Day Use de 24 h. Pagamento seguro pelo Stripe." },
  { q: "Que tipo de vídeo funciona melhor?", a: "Câmera parada, atrás ou ao lado da quadra, com boa luz e você aparecendo inteiro. Vídeos de celular na vertical também funcionam." },
];

function Zoom({ tab, onClose }: { tab: (typeof TABS)[number]; onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    close.current?.focus();
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); document.body.style.overflow = ""; prev?.focus(); };
  }, [onClose]);
  const Screen = tab.screen;
  return (
    <div className="lp-zoom" role="dialog" aria-modal="true" aria-label={`${tab.label} em tela cheia`} onClick={onClose}>
      <div className="lp-zoom-box" onClick={(e) => e.stopPropagation()}>
        <div className="lp-zoom-head">
          <div><b>{tab.label}</b><span className="mu">Tela real do aplicativo, com dados de demonstração.</span></div>
          <button ref={close} className="icon-btn plain" aria-label="Fechar" onClick={onClose}>✕</button>
        </div>
        <div className="lp-zoom-body"><Screen /></div>
      </div>
    </div>
  );
}

export default function Landing() {
  const [tab, setTab] = useState(TABS[0].id);
  const [zoom, setZoom] = useState(false);
  const cur = TABS.find((t) => t.id === tab) ?? TABS[0];
  const Screen = cur.screen;
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const onTabKey = (e: React.KeyboardEvent, i: number) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const j = (i + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length;
    setTab(TABS[j].id); tabRefs.current[j]?.focus();
  };

  return (
    <div className="lp">
      <header className="lp-nav">
        <a href="#topo" className="lp-logo"><img src="/icons/logo-ball.png" alt="" width={34} height={34} /><span><b className="brand">DataPlay</b><small>Análise inteligente de beach tennis</small></span></a>
        <nav aria-label="Seções"><a href="#recursos">Recursos</a><a href="#por-dentro">Veja por dentro</a><a href="#planos">Planos</a><a href="#como-funciona">Como funciona</a></nav>
        <div className="lp-nav-cta"><Link to="/login" className="lp-link">Entrar</Link><Link to="/signup" className="btn lp-sm">Criar conta</Link></div>
      </header>

      <main className="lp-main" id="topo">
        <section className="lp-hero">
          <div>
            <span className="lp-pill">● Beach tennis com dados</span>
            <h1>Seu treinador de beach tennis, a partir dos seus vídeos.</h1>
            <p className="lp-lead">Envie o vídeo do jogo e receba o que você faz bem, o que melhorar, mapa de calor, distância percorrida e exercícios para a próxima semana.</p>
            <div className="lp-cta"><Link to="/signup" className="btn">Começar grátis →</Link><a href="#por-dentro" className="btn ghost">Ver por dentro</a></div>
            <span className="mu lp-small">2 análises grátis para começar. Sem cartão.</span>
          </div>
          <div className="lp-phone" aria-hidden="true"><DemoHeat /></div>
        </section>

        <section id="recursos" className="lp-sec">
          <span className="lp-eyebrow">Recursos</span>
          <h2>Tudo para evoluir no seu jogo</h2>
          <p className="mu">Do vídeo ao treino da semana, num só lugar.</p>
          <div className="lp-grid">
            {FEATURES.map((f) => <article key={f.title} className="lp-card"><FeatureThumb kind={f.kind} /><h3>{f.title}</h3><p className="mu">{f.text}</p></article>)}
          </div>
        </section>

        <section id="por-dentro" className="lp-sec">
          <span className="lp-eyebrow">Veja por dentro</span>
          <h2>O DataPlay como ele é</h2>
          <p className="mu">Telas reais do aplicativo, com dados de demonstração.</p>
          <div className="lp-tabs" role="tablist" aria-label="Funcionalidades">
            {TABS.map((t, i) => (
              <button key={t.id} ref={(el) => { tabRefs.current[i] = el; }} role="tab" id={`tab-${t.id}`} aria-selected={t.id === tab} aria-controls="painel-demo" tabIndex={t.id === tab ? 0 : -1}
                onClick={() => setTab(t.id)} onKeyDown={(e) => onTabKey(e, i)}>{t.label}</button>
            ))}
          </div>
          <div className="lp-show" role="tabpanel" id="painel-demo" aria-labelledby={`tab-${cur.id}`}>
            <div className="lp-show-text">
              <h3>{cur.label}</h3>
              <p>{cur.text}</p>
              <button className="btn ghost" onClick={() => setZoom(true)}>⤢ Ampliar tela</button>
            </div>
            <div className="lp-phone lp-phone-click" onClick={() => setZoom(true)} title="Ampliar tela"><Screen /></div>
          </div>
        </section>

        <section id="como-funciona" className="lp-sec">
          <span className="lp-eyebrow">Como funciona</span>
          <h2>Grave. Envie. Evolua.</h2>
          <div className="lp-steps">
            {STEPS.map((s) => <div key={s.n} className="lp-card"><span className="lp-num">{s.n}</span><h3>{s.t}</h3><p className="mu">{s.d}</p></div>)}
          </div>
        </section>

        <section id="planos" className="lp-sec">
          <span className="lp-eyebrow">Planos</span>
          <h2>Comece grátis. Pague só se gostar.</h2>
          <div className="lp-plans">
            {PLANS.map((p) => (
              <article key={p.name} className={`lp-card lp-plan${p.hot ? " hot" : ""}`}>
                {p.hot && <span className="lp-pill">Mais escolhido</span>}
                <h3>{p.name}</h3>
                <div className="lp-price">{p.price}{p.per && <small>{p.per}</small>}</div>
                <span className="mu">{p.note}</span>
                <ul>{p.items.map((x) => <li key={x}>{x}</li>)}</ul>
              </article>
            ))}
          </div>
          <span className="mu lp-small">Valores em reais. Pagamento seguro pelo Stripe. Créditos de pacote valem 12 meses; os do Pro renovam todo mês.</span>
        </section>

        <section className="lp-sec lp-faq">
          <span className="lp-eyebrow">Perguntas frequentes</span>
          <h2>O que você precisa saber</h2>
          {FAQ.map((f) => <details key={f.q} className="lp-card"><summary>{f.q}</summary><p className="mu">{f.a}</p></details>)}
        </section>

        <section className="lp-sec lp-final">
          <h2>Pronto para ver o seu jogo de outro jeito?</h2>
          <p className="mu">Crie sua conta e envie o primeiro vídeo hoje.</p>
          <div className="lp-cta"><Link to="/signup" className="btn">Criar conta grátis</Link><Link to="/login" className="btn ghost">Já tenho conta</Link></div>
          <div className="lp-install"><InstallCard /></div>
        </section>
      </main>

      <footer className="lp-foot"><span>© {new Date().getFullYear()} DataPlay</span><span><Link to="/termos" className="lp-link">Termos de Uso</Link> · <Link to="/privacidade" className="lp-link">Política de Privacidade</Link></span></footer>
      {zoom && <Zoom tab={cur} onClose={() => setZoom(false)} />}
    </div>
  );
}
