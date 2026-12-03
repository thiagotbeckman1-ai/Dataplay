import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { LEGAL } from "../lib/legal";

const Mail = () => <a href={`mailto:${LEGAL.contactEmail}`}>{LEGAL.contactEmail}</a>;

function Doc({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="legal">
      <Link to="/" className="mu">← Voltar ao DataPlay</Link>
      <h1>{title}</h1>
      <p className="mu">Versão de {LEGAL.versionLabel}. Em conformidade com a Lei Geral de Proteção de Dados (Lei 13.709/2018, LGPD) e o Código de Defesa do Consumidor.</p>
      {children}
      <p className="mu" style={{ marginTop: 32 }}><Link to="/termos">Termos de Uso</Link> · <Link to="/privacidade">Política de Privacidade</Link></p>
    </main>
  );
}

export function Privacy() {
  return (
    <Doc title="Política de Privacidade">
      <h2>1. Quem somos</h2>
      <p>O controlador dos dados é {LEGAL.controller}. Canal do titular de dados e suporte: <Mail />.</p>

      <h2>2. Dados que tratamos</h2>
      <ul>
        <li><b>Conta:</b> nome ou apelido, e-mail e senha (a senha é guardada criptografada pelo provedor de autenticação; não temos acesso a ela).</li>
        <li><b>Perfil esportivo (opcional):</b> nível, mão dominante, tempo de jogo, lado da quadra, estilo, frequência, nível de competição, objetivos, ano de nascimento, altura e peso.</li>
        <li><b>Dados de saúde (opcional e sensível):</b> regiões com lesão ou dor, situação e observações. Só são usados se você marcar o consentimento específico no perfil, e servem apenas para adaptar exercícios, respostas do treinador e a nota de aderência da raquete.</li>
        <li><b>Vídeos de jogo</b> que você envia, a marcação dos cantos da quadra e o toque que indica você no vídeo.</li>
        <li><b>Fotos da raquete</b> que você envia.</li>
        <li><b>Resultados gerados:</b> análises, métricas (como mapa de calor e distância), metas, plano de treino e vídeos de melhores momentos.</li>
        <li><b>Mensagens ao treinador virtual.</b> Se você falar a pergunta, a voz é convertida em texto pelo seu próprio aparelho; nenhum áudio é enviado para nós.</li>
        <li><b>Compras e créditos:</b> plano, compras e movimentação de créditos. Os dados do cartão são tratados diretamente pelo processador de pagamentos (Stripe); não temos acesso ao número do cartão.</li>
        <li><b>Notificações:</b> se você ativar, o endereço técnico de notificação do seu aparelho.</li>
        <li><b>Dados técnicos:</b> registros de acesso e de erro necessários para segurança e para manter o serviço funcionando.</li>
      </ul>

      <h2>3. Para que usamos</h2>
      <p>Para criar e manter sua conta, analisar os vídeos e fotos que você enviar, gerar relatórios, métricas, vídeos de melhores momentos e respostas do treinador, processar pagamentos e créditos, enviar avisos que você ativou, prevenir fraude e abuso, dar suporte e melhorar o produto.</p>

      <h2>4. Bases legais</h2>
      <ul>
        <li>Execução de contrato: prestar o serviço que você contratou ou pediu.</li>
        <li>Consentimento: dados de saúde (art. 11, I, da LGPD) e notificações. Você pode revogar a qualquer momento no app.</li>
        <li>Legítimo interesse: segurança, prevenção de fraude e melhoria do serviço.</li>
        <li>Cumprimento de obrigação legal: registros de pagamento e fiscais.</li>
      </ul>

      <h2>5. Pessoas que aparecem nos vídeos</h2>
      <p>Seus vídeos podem mostrar outros jogadores e pessoas ao redor da quadra. Ao enviar, você declara que tem autorização delas. A análise se concentra no jogador que você marcar. Usamos um detector automático de pessoas só para localizar jogadores na imagem; ele não identifica quem é cada pessoa. No vídeo de melhores momentos, oferecemos desfoque automático do entorno da quadra e do rosto dos outros jogadores, que pode falhar em alguns quadros: confira antes de publicar. Quem publica o vídeo nas redes sociais é você.</p>

      <h2>6. Com quem compartilhamos</h2>
      <p>Usamos fornecedores contratados que tratam os dados apenas para prestar o serviço, com medidas de segurança adequadas:</p>
      <ul>
        <li><b>Supabase:</b> banco de dados, autenticação e armazenamento privado dos vídeos e fotos.</li>
        <li><b>Anthropic:</b> inteligência artificial que recebe quadros do vídeo, a foto da raquete, seu perfil esportivo e suas mensagens somente para gerar os resultados que você pediu. Pelos termos do provedor, dados enviados pela API não são usados para treinar os modelos dele.</li>
        <li><b>Railway:</b> servidor que processa os vídeos.</li>
        <li><b>Netlify:</b> hospedagem do site.</li>
        <li><b>Stripe:</b> pagamentos.</li>
        <li><b>Serviço de notificações do seu navegador</b> (Apple, Google ou Mozilla), se você ativar os avisos.</li>
      </ul>
      <p>Não vendemos seus dados e não os usamos para publicidade.</p>

      <h2>7. Transferência internacional</h2>
      <p>Esses fornecedores processam dados fora do Brasil, principalmente nos Estados Unidos, com as salvaguardas previstas na LGPD, como cláusulas contratuais de proteção de dados.</p>

      <h2>8. Por quanto tempo guardamos</h2>
      <ul>
        <li>Vídeos originais: apagados automaticamente 30 dias após o envio.</li>
        <li>Vídeos de melhores momentos: apagados automaticamente 30 dias após serem gerados.</li>
        <li>Conta, perfil, análises, fotos da raquete e mensagens: enquanto sua conta existir. Você pode apagar análises e raquetes a qualquer momento.</li>
        <li>Ao excluir a conta, apagamos seus dados e arquivos. Registros de pagamento ficam com o processador de pagamentos pelo prazo exigido por lei.</li>
      </ul>

      <h2>9. Seus direitos</h2>
      <p>Você pode pedir confirmação de tratamento, acesso, correção, anonimização, portabilidade, eliminação, informação sobre compartilhamento e revogação de consentimento. No próprio app, em Perfil, você pode corrigir seus dados, baixar uma cópia deles, desmarcar o consentimento de saúde e excluir a conta. Para qualquer outro pedido, escreva para <Mail />. Você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).</p>

      <h2>10. Segurança</h2>
      <p>Usamos conexão criptografada, acesso restrito por usuário a cada registro, armazenamento privado com links temporários e segredos guardados só no servidor. Nenhum sistema é totalmente imune a falhas; comunicaremos incidentes relevantes conforme a lei.</p>

      <h2>11. Armazenamento no aparelho</h2>
      <p>O app guarda no seu navegador apenas o necessário para manter você conectado e suas preferências (como o tema). Não usamos cookies de anúncio nem de rastreamento.</p>

      <h2>12. Menores de idade</h2>
      <p>O serviço é destinado a maiores de 18 anos.</p>

      <h2>13. Alterações</h2>
      <p>Podemos atualizar esta política. Mudanças relevantes serão avisadas no app, e a data da versão fica no topo deste documento.</p>
    </Doc>
  );
}

export function Terms() {
  return (
    <Doc title="Termos de Uso">
      <p>Ao criar uma conta, você concorda com estes termos e com a <Link to="/privacidade">Política de Privacidade</Link>. “DataPlay”, “nós” e “nosso” se referem a {LEGAL.controller}.</p>

      <h2>1. O serviço</h2>
      <p>O DataPlay analisa vídeos de beach tennis com inteligência artificial e oferece relatório por habilidade, mapa de calor e métricas de movimentação, treinador virtual, avaliação de raquete por foto, metas, plano de treino e vídeos de melhores momentos para compartilhar.</p>

      <h2>2. Conta</h2>
      <p>Você deve ter 18 anos ou mais, informar dados verdadeiros e proteger sua senha. Você é responsável pelas atividades da sua conta.</p>

      <h2>3. Créditos, planos e pagamentos</h2>
      <ul>
        <li>Cada análise de vídeo consome créditos, conforme indicado antes do envio. Novas contas recebem créditos gratuitos.</li>
        <li>Plano Pro: assinatura mensal com créditos renovados a cada mês, cobrada até você cancelar. Você cancela quando quiser em Planos; o acesso continua até o fim do período já pago.</li>
        <li>Pacotes de créditos: pagamento único, créditos válidos por 12 meses.</li>
        <li>Day Use: pagamento único, créditos e acesso válidos por 24 horas.</li>
        <li>Se uma análise falhar por erro do sistema, o crédito é devolvido automaticamente.</li>
        <li>Compras pela internet podem ser desfeitas em até 7 dias, nos termos do art. 49 do Código de Defesa do Consumidor. Para pedir, escreva para <Mail />.</li>
        <li>Os pagamentos são processados pelo Stripe.</li>
      </ul>

      <h2>4. Natureza dos resultados</h2>
      <p>Os resultados são gerados por IA a partir de quadros amostrados do vídeo e podem conter erros. As métricas de movimentação são estimativas e dependem da qualidade do vídeo e da marcação da quadra. Os resultados são orientações de treino: não substituem um professor ou treinador, não são diagnóstico ou orientação médica e não garantem desempenho ou vitória. Em caso de dor ou lesão, procure um profissional de saúde.</p>

      <h2>5. Seus vídeos e pessoas filmadas</h2>
      <p>O conteúdo que você envia continua sendo seu. Você nos autoriza a processá-lo apenas para prestar o serviço, conforme a Política de Privacidade. Você declara ter o direito de enviar os vídeos e a autorização das pessoas que aparecem neles. É proibido enviar conteúdo ilícito, ofensivo ou de terceiros sem autorização. Você é o único responsável pelo que publicar nas redes sociais a partir dos vídeos gerados.</p>

      <h2>6. Uso aceitável</h2>
      <p>É proibido tentar acessar dados de outras contas, burlar o sistema de créditos ou de pagamento, automatizar o uso de forma abusiva ou sobrecarregar a plataforma.</p>

      <h2>7. Propriedade intelectual</h2>
      <p>A marca, o design, o software e as vozes de narração do DataPlay pertencem a {LEGAL.controller} ou a seus licenciantes.</p>

      <h2>8. Disponibilidade e responsabilidade</h2>
      <p>O serviço pode ficar indisponível para manutenção ou por falhas de fornecedores. Nos limites da lei, não respondemos por perdas indiretas nem por decisões tomadas com base nos resultados.</p>

      <h2>9. Alterações e encerramento</h2>
      <p>Podemos alterar estes termos, avisando no app. Podemos suspender contas que os violem. Você pode excluir sua conta a qualquer momento em Perfil.</p>

      <h2>10. Lei aplicável</h2>
      <p>Estes termos seguem as leis do Brasil. Fica eleito o foro do domicílio do consumidor.</p>
    </Doc>
  );
}
