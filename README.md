# DataPlay (React Native + Expo + Supabase)

Reconstrução do MVP do Base44. Fatias prontas: app (cadastro/login, início, histórico, perfil, envio de vídeo), créditos atômicos e **worker de análise com IA** (`worker/`).

## O que já está implementado (código escrito)
- Auth por e-mail/senha, recuperação de senha, sessão em SecureStore, logout.
- Início (créditos, plano, últimas análises), Histórico, Perfil esportivo (nome, nível, mão dominante).
- Nova análise: seleção, prévia, validação de formato/tamanho/duração, custo antes do envio, confirmação, upload direto ao Supabase Storage com progresso e cancelamento.
- Migration SQL com RLS, planos/custos configuráveis, reserva e liquidação de créditos (idempotentes) e perfil+créditos no cadastro.
- Edge Functions: `create-analysis`, `complete-upload`, `cancel-analysis`.
- Resultado da análise exibido a partir de `analysis_results`; métricas só aparecem se `status = "calculated"`.

## Ainda NÃO existe (pendente)
- **Worker em produção**: o código existe em `worker/`, mas precisa de um host (Docker) e de chaves; sem ele as análises ficam "Na fila".
- Seleção do jogador a analisar no vídeo (o modelo analisa o mais visível e avisa nas limitações).
- Treinador virtual, análise de raquete, planos/pagamentos/Day Use (tabelas existem; sem compra nem tela de planos).
- Exclusão de conta, exportação de dados e exclusão manual de vídeos/análises.
- Política de privacidade e termos de uso; limite de taxa; testes automatizados.

## O que foi verificado
- Rodei de fato os **6 testes** do worker (`worker/tests`: plano de quadros, métricas, evidências) — passaram. São só as funções puras.
- **Não** rodei: `npm install`, `tsc`, lint do app, as migrations no Postgres, as Edge Functions, o worker com ffmpeg/Storage/IA reais nem o app no celular. O código foi escrito sem rede; espere ajustes de versão (`npx expo install --fix`) e pequenos erros de tipo.

## Worker de análise (`worker/`)
Fluxo: pega job (`claim_analysis_job`, SKIP LOCKED) → baixa o vídeo do Storage em streaming → ffprobe/ffmpeg extrai até `MAX_FRAMES` quadros → IA (interface `Analyzer`, provedor `anthropic` implementado) → validação com zod → grava resultado e consome o crédito numa única transação SQL.
- Falha recuperável (rede, 429, 5xx, JSON inválido) reenfileira até `MAX_ATTEMPTS`; falha definitiva ou tentativas esgotadas marca `failed` e **devolve o crédito**. Jobs abandonados (worker caiu) são retomados após `STALE_SECONDS`.
- A cada 5 min cancela envios que nunca terminaram (devolve crédito); a cada hora apaga do Storage os vídeos com retenção vencida (30 dias por padrão, `VIDEO_RETENTION_DAYS`).
- **Métricas vêm do código, não do modelo**: só duração e nº de quadros são "calculadas"; velocidade, rastreio, mapa de calor e contagem de golpes saem como "indisponível". Achados sem quadro de evidência válido são descartados.
- Como rodar: `cd worker && npm install && npm test`; para subir: configure as variáveis do `.env.example` e `npm start` (ou `docker build`). Escale rodando mais processos.
- Custo por análise ≈ (MAX_FRAMES imagens + texto) como entrada + até `AI_MAX_OUTPUT_TOKENS` de saída, mais o worker e o armazenamento. Preencha com a tabela de preços atual do seu provedor; limite o gasto reduzindo `MAX_FRAMES`/`FRAME_WIDTH`.

## Como executar
1. `npm install && npx expo install --fix`
2. Crie um projeto Supabase; aplique `supabase/migrations/0001_core.sql` (`supabase db push`).
3. Copie `.env.example` para `.env` e preencha `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
4. Storage: a migration `0007` cria o bucket privado `dataplay` (não precisa de CORS nem de outro serviço). Confira o limite de tamanho por arquivo e de espaço do seu plano do Supabase em Settings → Storage: vídeos maiores que o limite global do projeto serão recusados.
5. Segredos das functions: `supabase secrets set VIDEO_RETENTION_DAYS=30 AI_API_KEY=... AI_MODEL=...` (o bucket é `dataplay` por padrão; mude com `STORAGE_BUCKET`).
6. Aplique também `supabase/migrations/0002_worker.sql` e `0003_coach.sql` e `0004_racket.sql` e `0005_billing.sql`.
7. `supabase functions deploy create-analysis complete-upload cancel-analysis coach-chat racket-upload-url racket-analyze billing-checkout billing-portal`
8. Suba o worker (seção acima).
9. `npx expo start` (use um development build; o app usa módulos nativos).

## Decisões e limites conhecidos
- Planos e custos ficam em `plans` e `analysis_costs`; os valores semeados são **de demonstração**.
- A duração do vídeo vem do aparelho e não é reverificada no servidor; tamanho é verificado no Storage.
- Campos do MVP sem validação (velocidade da bola, heatmaps, categoria A–D, accuracy_score) **não foram migrados**.
- Lesões, peso e idade do MVP não foram coletados (dados sensíveis); entrarão como opcionais se forem necessários.
- Marketplace, social, ligas e BBQ ficaram fora da v1.
- Identidade visual provisória (`src/lib/theme.ts`).

## Projeto web (`web/`): React + Vite + TypeScript
Mesmo backend (Supabase: banco, Edge Functions e Storage) e as mesmas regras do app nativo; telas e consultas foram escritas para serem portadas para o React Native.
- Telas com backend real: cadastro, login e recuperação de senha, início com **painel acumulado** (contagens reais de `analysis_results`), nova análise (validação, custo, confirmação, upload com progresso e cancelamento), resultado, histórico, perfil e **movimentações de crédito** (`credit_transactions`).
- Rodar: `cd web && npm install && cp .env.example .env` (preencha as duas variáveis) `&& npm run dev`.
- No Supabase Auth, cadastre a URL do site em Redirect URLs.
- **Não foi executado** (`npm install`, `tsc`, `vite build` e o app no navegador ficaram sem rodar, por falta de rede).
- Ainda sem backend, portanto fora do projeto web: treinador virtual, raquete por foto, planos/Day Use/pagamentos, notificações, compartilhar resumo, exclusão de conta/vídeos/análises e exportação de dados. A prévia navegável em React mostra como ficarão.

## Treinador virtual (`coach-chat`)
- Função de servidor: valida a mensagem (até 1000 caracteres), aplica a **cota diária do plano** (`plans.coach_daily_messages`, atômica; valores de demonstração), monta o contexto no servidor (perfil + 3 análises concluídas mais recentes) e chama a IA (`AI_PROVIDER=anthropic`, `AI_API_KEY`, `AI_MODEL` como segredos da função: `supabase secrets set ...`).
- O prompt proíbe inventar partidas ou números, trata o contexto como dado (não como instrução), evita diagnóstico médico e responde em português. Falha da IA devolve a cota ao usuário.
- Tela web `/coach`: painel com gráfico real, sugestões da análise mais recente e chat (histórico, nova conversa, contador de mensagens).
- Verificado: 5 testes das funções puras (`node --test supabase/tests/coach.test.ts`) passaram. **Não verificado:** migration, função no Deno, chamada real à IA e a tela no navegador.
- Fora desta etapa: o treinador **não** responde sobre raquete (módulo ainda sem backend); excluir conversas pelo app e controle de custo por usuário além da cota diária.

## Raquete (`racket-*`)
- Fluxo: foto → URL assinada → Storage (privado) → `racket-identify` (IA de visão sugere marca/modelo/formato só do que é visível) → **você confirma/corrige** → `racket-save` valida e calcula **no servidor** a nota de compatibilidade (0 a 10, regras gerais por nível, formato, equilíbrio e peso), os motivos e as alternativas.
- Honestidade: peso/equilíbrio/formato só são preenchidos pela foto se estiverem visíveis; especificações de modelos conhecidos vêm exclusivamente da tabela `racket_catalog`, que **você** precisa popular com dados verificados (começa vazia). Sem catálogo, as alternativas são perfis de características, nunca modelos inventados. A nota exige o nível no perfil.
- Limites: identificações por foto limitadas por dia (`RACKET_ID_DAILY_LIMIT`, padrão 10). O treinador passa a conhecer a raquete e a nota.
- Verificado: 7 testes das regras da raquete e 6 do treinador (13 no total, `node --test supabase/tests/*.test.ts`). **Não verificado:** migration, funções no Deno, identificação real por IA, tela no navegador.
- Pendente: apagar a raquete e a foto do Storage pelo app (hoje a foto fica até você limpar o bucket), e a aba equivalente no app React Native.

## Verificação automática (GitHub Actions)
`.github/workflows/ci.yml` roda a cada push e pull request: testes das regras puras (supabase e worker), build do projeto web (inclui checagem de tipos), checagem de tipos do worker e do app nativo. **O workflow ainda não rodou**: os testes de regras eu executei localmente, mas as checagens de tipos e o build dependem de `npm install` e podem falhar na primeira execução; corrija os erros apontados pelo log.

### Busca de especificações pela web (`racket-lookup`)
Depois da foto (ou digitando marca e modelo), o botão **Buscar especificações na web** usa a busca do provedor de IA e só preenche formato, equilíbrio e peso que a página **informa explicitamente**; equilíbrio em milímetros ou pesos em faixa ficam em branco. A função descarta o resultado se a URL citada não estiver entre as páginas que a busca realmente recuperou, e a tela mostra o link da fonte para você conferir antes de salvar (a fonte é gravada em `specifications.source_url`). Requer que a ferramenta de busca web esteja habilitada na sua conta do provedor (gera custo por busca) e conta no mesmo limite diário da identificação por foto. Verificado: testes de `parseLookup` (3 novos). Não verificado: chamada real à busca.

## Planos, créditos e pagamentos (Stripe)
- **Tela `/plans`** (web): compara Gratuito, Pro (assinatura) e Day Use (24 h, pagamento único). Limites vêm da tabela `plans`; o **valor aparece no Stripe Checkout** (nenhum preço está no código). O app só mostra o plano ativo depois que o **servidor** confirma (consulta por ~30 s ao voltar do pagamento).
- **Funções:** `billing-checkout` (cria a sessão; o preço sai do banco, nunca do cliente; bloqueia compra duplicada), `billing-portal` (gerenciar/cancelar assinatura) e `stripe-webhook` (**deploy com `--no-verify-jwt`**; verifica a assinatura do Stripe).
- **Webhook:** eventos deduplicados (`payment_events`), créditos idempotentes (`grant_credits` com chave única por fatura/compra), Day Use expira 24 h depois, calculado no servidor, e reentrega não estende o prazo. Trata `checkout.session.completed`, `invoice.paid` (créditos mensais do Pro), `customer.subscription.updated/deleted` e `charge.refunded` (encerra o Day Use; **créditos já concedidos não são retirados automaticamente**).
- **Configurar:** (1) no Stripe, crie dois produtos/preços (Pro recorrente e Day Use único) e um endpoint de webhook apontando para a função com os eventos acima; (2) `supabase secrets set STRIPE_SECRET_KEY=... STRIPE_WEBHOOK_SECRET=... SITE_URL=https://seu-site`; (3) `update plans set stripe_price_id='price_...' where code='pro'` (e `day_use`). Teste primeiro em modo de teste do Stripe.
- **Importante:** o Stripe vale para o **site**. Dentro do app nativo, vender créditos/assinaturas digitais costuma exigir a compra nativa (Apple/Google, por exemplo via RevenueCat); por isso o app React Native não terá este botão sem essa decisão.
- Verificado: 6 testes das regras de cobrança (22 no total). **Não verificado:** migration, funções no Deno, pagamento real e a tela no navegador.
- Pendente: nota fiscal/recibo próprio, cobrança de créditos avulsos, reembolso que retire créditos e a aba de planos no app nativo.

## PWA, layout e navegação (rodada atual)
- **Layout** inspirado no MVP: tema escuro, gradiente roxo→rosa, navegação inferior (Início, Relatórios, **Analisar** em destaque, Treinador, Perfil) e menu lateral (raquete, planos, créditos, avisos, administração). Alvos de toque ≥ 44 px, áreas seguras do iPhone, foco visível.
- **Fora do escopo por decisão sua:** páginas "Análise de partidas" e "Registro ao vivo" não existem.
- **PWA:** `web/public/manifest.webmanifest`, `web/public/sw.js` (casca offline; nunca guarda API nem vídeo), ícones em `web/public/icons/`. Instalar: Chrome/Android "Instalar app"; iPhone: Compartilhar → "Adicionar à Tela de Início".
- **Notificações:** a migration `0006` cria `notifications` (um aviso é gerado por trigger quando a análise conclui ou falha) e `push_subscriptions`. O worker (`worker/src/notify.ts`, biblioteca `web-push`) envia o push a cada 10 s. Gere as chaves com `npx web-push generate-vapid-keys` e preencha `VITE_VAPID_PUBLIC_KEY` (web) e `VAPID_*` (worker). Sem VAPID os avisos continuam aparecendo dentro do app. No iOS o push só funciona com o app instalado (iOS 16.4+).
- **Painel DataPlay (aba do painel, só admin):** cadastros, ativos 7/30 dias, assinantes, funil de ativação, cadastros × análises por dia, usuários por plano e lista com e-mail mascarado. É um painel próprio, separado do SearchIN, para não mexer nele: ajuste as métricas se faltar algo. Para ser admin: `insert into public.admins (user_id) values ('<uuid>');` no SQL Editor. As funções `admin_*` recusam quem não está na tabela.
- **Custos (aba do painel, só admin):** calculadora de custo de IA por análise e preço mínimo; veja `docs/cost-model.md`. O worker passa a gravar tokens por análise em `analysis_usage`.
- **Não verificado:** assim como antes, não pude instalar dependências aqui, então `tsc`, `vite build`, a migration 0006 e o push real **não foram executados**. Rode o CI ou `cd web && npm install && npm run build`. Testes de funções puras (cost, worker, supabase) passam.

## Armazenamento: Supabase Storage no lugar do Cloudflare R2
- Um serviço a menos: vídeos e fotos ficam no bucket privado `dataplay` (migration `0007`), acessados só por URL assinada.
- Upload assinado do Supabase vale por tempo fixo (cerca de 2 horas) e usa corpo multipart; o web e o app nativo já enviam assim.
- **Não verificado:** upload multipart pelo app nativo (Expo `createUploadTask`) e o upload assinado em geral precisam de teste real. Custo e limites do Storage devem ser conferidos no plano contratado (campo "Armazenamento" da aba Custos).
- Se um dia o volume de vídeo pesar, dá para voltar a um bucket S3 compatível trocando só `worker/src/storage.ts` e as 4 Edge Functions de upload.

## Mapa de calor e distância percorrida (`court.ts`, `tracker.ts`, `movement.ts`, `detector.ts`)
- **No app:** ao enviar o vídeo, o usuário marca os 4 cantos da quadra e toca em si num quadro (opcional). Só coordenadas vão para o servidor (`analysis_jobs.tracking`, validado em `create-analysis`).
- **No worker:** o vídeo é lido a `TRACK_FPS` quadros/s (ffmpeg, RGB cru), um modelo ONNX local detecta pessoas, uma homografia converte a posição dos pés em metros na quadra 16 x 8 m, e o rastreador (continuidade de posição + cor da roupa) segue o jogador marcado em todo o vídeo. Saem: mapa de calor (grade de 0,5 m), distância, arrancadas e tempo por zona. Esses números entram no prompt como texto calculado por código.
- **Falha segura:** qualquer erro no rastreamento vira "indisponível" com o motivo; a análise e o crédito não são afetados. Rastreado em menos de 40% do vídeo também vira indisponível.
- **Testado aqui:** geometria, rastreador (inclusive cruzamento de jogadores), métricas e parser do detector, com dados sintéticos. **NÃO testado:** modelo ONNX real, `onnxruntime-node` e ffmpeg em vídeo de jogo real. Faça um teste com um vídeo seu antes de divulgar.
- **Modelo:** informe `PERSON_MODEL_PATH` com um ONNX de detecção de pessoas no formato YOLOv8. Atenção à licença do modelo escolhido (o YOLOv8 da Ultralytics é AGPL).
- **Limites:** câmera precisa ficar parada; posição é estimada pelos pés (corte na imagem erra); jogadores muito pequenos ou ocultos não são rastreados. Velocidade do saque ainda não está implementada.
- **Cópias compartilhadas:** `court.ts` e `athlete.ts` existem em worker, função do Supabase e app; edite em `worker/src` e rode `scripts/sync-shared.sh` (um teste falha se divergirem).

## Raquete automática (`racket-analyze`)
Foto (câmera ou galeria) -> IA de visão lê marca/modelo -> busca na web (preço em R$ e especificações) -> nota de aderência calculada no servidor com o perfil (nível, estilo e, com consentimento, lesões). O usuário não digita nada; "Não é essa raquete?" aceita só marca e modelo. Preço, equilíbrio e peso só valem com fonte https realmente recuperada pela busca; senão aparecem como "não encontrado". Custo: busca na web a US$ 10 por 1.000 buscas (até 3 por análise) mais tokens. Requer a busca na web habilitada no Console da Anthropic.

## Deploy das funções (Supabase)
Publicadas no projeto kskvjuyiqgofeanlmnsn: create-analysis, complete-upload, cancel-analysis, racket-upload-url, racket-analyze, coach-chat (verify_jwt desligado: cada uma valida o token do usuário). Segredos necessários no painel (Edge Functions > Secrets): AI_PROVIDER=anthropic, AI_API_KEY, AI_MODEL. Ainda não publicadas: billing-checkout, billing-portal, stripe-webhook (dependem do Stripe).

## Vídeo de melhores momentos (compartilhar)
- Na análise concluída, o botão **Criar vídeo para compartilhar** chama `highlight-request`; o worker (`worker/src/highlights/`) monta um MP4 vertical 1080x1920 com os trechos dos segundos apontados na análise (até 5 trechos, ~40 s), legenda, logo e cartão final DataPlay. Só metadados no banco (`highlight_videos`, migration 0014); o arquivo fica no Storage por 30 dias e é servido por `media-url` (URL assinada).
- Desfoque de privacidade: ao redor da quadra (precisa dos 4 cantos marcados no envio) e nos rostos dos outros jogadores (precisa de `PERSON_MODEL_PATH`). É automático e pode falhar em alguns quadros; o app pede conferência antes de publicar.
- Requer `ffmpeg` e fonte (Dockerfile instala `fonts-dejavu-core`); `FONT_FILE` e `LOGO_FILE` são opcionais. Limite diário: `HIGHLIGHT_DAILY_LIMIT` (padrão 5, na função).

## Resumo da análise e raquete
- A IA classifica cada achado por habilidade (`skill`); o app mostra um gráfico-resumo e deixa a análise completa recolhível.
- Raquete: foto na tela e histórico das pesquisadas (`media-url` assina a foto).
