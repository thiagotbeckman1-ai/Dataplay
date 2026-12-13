# DataPlay

Análise de vídeos de **beach tennis** com IA: o jogador envia um vídeo, recebe um relatório por habilidade, mapa de calor e distância percorrida, conversa com um treinador virtual, vê a técnica do corpo (esqueleto) nos lances, avalia a raquete por foto e fala com o suporte pelo app.

**Lançamento atual: web PWA** (instalável no celular). O app nativo (Expo) existe no repositório, mas está parado e fica para depois.

| Parte | Pasta | Tecnologia | Onde roda |
|---|---|---|---|
| Site / PWA (produto principal) | `web/` | React 18 + Vite + TypeScript + React Query | Netlify em **https://dataplay.ia.br** (`netlify.toml` na raiz) |
| Banco, autenticação, arquivos | `supabase/` | Postgres com RLS, Edge Functions (Deno), Storage privado | Supabase |
| Processamento de vídeo | `worker/` | Node 22 + ffmpeg + ONNX (YOLOX) + API do Claude | Railway (Docker) |
| App nativo (pausado) | `app/`, `src/` | Expo 54 / React Native | — |

## Funcionalidades

- **Conta**: cadastro, login, recuperação de senha, perfil esportivo (nível, mão, posição, estilo, frequência; lesões só com consentimento).
- **Nova análise**: validação de formato/tamanho/duração pelo plano, custo em créditos antes do envio, marcação dos 4 cantos da quadra e do jogador (opcional), upload direto ao Storage com progresso e cancelamento.
- **Relatório**: resumo, pontos fortes, oportunidades, achados técnicos e táticos com o segundo do vídeo, exercícios, radar de habilidades, mapa de calor, distância, arrancadas e tempo por zona. Métricas só aparecem quando foram **calculadas por código**; o resto aparece como "indisponível" com o motivo.
- **Evolução e metas**, **plano de treino** com check-in e lembretes (18h de Brasília, só se o ritmo da semana estiver atrasado).
- **Treinador virtual** (`/coach`): chat com o contexto do jogador montado no servidor e cota diária por plano. Pergunta por voz **sem custo**: ditado do próprio navegador (botão 🎤) ou o microfone do teclado do celular. Nenhum áudio vai ao servidor.
- **Raquete por foto**: a IA lê marca e modelo, busca especificações e preço em R$ na web (só aceita fonte realmente recuperada) e calcula no servidor a nota de aderência ao perfil. O usuário pode corrigir marca/modelo e **apagar a raquete e a foto**.
- **Suporte**: botão ao lado do sino abre a tela Suporte (tabela `support_tickets`, até 10 chamados por dia). A equipe responde pela aba Suporte do Painel GTS (função `admin`, com sugestão de resposta por IA) e a resposta avisa a pessoa no sino.
- O recurso "vídeo para redes" (Shorts) foi retirado em 13/12/2026 (migração 0026).
- **Planos e créditos** via Stripe: Gratuito, Pro (assinatura), pacotes avulsos (validade 12 meses) e Day Use (24 h).
- **Avisos**: notificações no app (geradas por gatilho no banco) e web push (VAPID).
- **Administração** (só quem está em `public.admins`): painel DataPlay (cadastros, ativos, funil, planos, usuários com e-mail mascarado) e calculadora de custos com o uso real de tokens.
- **Apagar análise**: remove vídeo e relatório (não devolve créditos).

## Como as peças se conectam

1. O site chama `create-analysis`, que reserva o crédito de forma atômica e devolve uma URL de upload assinada.
2. O navegador envia o vídeo direto ao Storage; `complete-upload` confere o arquivo e coloca a análise na fila.
3. O worker pega o job (`claim_analysis_job`, `SKIP LOCKED`), extrai até `MAX_FRAMES` quadros, roda o rastreamento (se houver marcação), chama a IA, valida o JSON com zod e grava o resultado e o consumo do crédito numa única transação.
4. Falha recuperável reenfileira (até `MAX_ATTEMPTS`); falha definitiva marca `failed` e **devolve o crédito**. Um gatilho cria o aviso ao usuário.
5. No tempo livre, o worker envia push, apaga vídeos vencidos (30 dias), expira créditos com validade e envia lembretes de treino.

## Edge Functions (`supabase/functions`)

Todas validam o token do usuário no código (publicadas com `verify_jwt` desligado).

| Função | Para quê |
|---|---|
| `create-analysis`, `complete-upload`, `cancel-analysis`, `delete-analysis` | Ciclo da análise |
| `media-url` | URL assinada da foto da raquete |
| `racket-upload-url`, `racket-analyze`, `racket-delete` | Raquete por foto |
| `coach-chat` | Treinador virtual |
| `billing-checkout`, `billing-portal`, `stripe-webhook` | Pagamentos (o webhook verifica a assinatura do Stripe) |
| `admin` | Painel GTS: visão geral, dar créditos, excluir conta e responder chamados de suporte (só `ADMIN_EMAILS` ou a tabela `admins`) |

Código compartilhado em `_shared/`. `court.ts` e `athlete.ts` têm a fonte da verdade em `worker/src` e são copiados para `supabase/functions/_shared` e `web/src/lib` por `scripts/sync-shared.sh` (um teste falha se divergirem).

## Banco (`supabase/migrations`)

Migrations numeradas de `0001` a `0021`. Pontos principais: RLS em todas as tabelas; escrita em créditos, análises e assinaturas só pelo servidor (service role); créditos com reserva/consumo/devolução idempotentes; eventos do Stripe deduplicados (`payment_events`); `0009` concede os privilégios de tabela às roles da API (o projeto não concede por padrão: **toda tabela nova precisa de `grant`**).

## Variáveis de ambiente

**Site (Netlify, públicas):** `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (já em `netlify.toml`), `VITE_VAPID_PUBLIC_KEY` (opcional, push).

**Edge Functions (Supabase → Edge Functions → Secrets):** `AI_PROVIDER=anthropic`, `AI_API_KEY`, `AI_MODEL`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SITE_URL`. Opcionais: `STORAGE_BUCKET` (padrão `dataplay`), `VIDEO_RETENTION_DAYS` (30), `RACKET_ID_DAILY_LIMIT` (10), `SUPPORT_AI_MODEL` (padrão `claude-haiku-5-5`, só para a sugestão de resposta do suporte).

**Worker (Railway → Variables):** `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL` (padrão `claude-sonnet-5-5`). Opcionais: `MAX_FRAMES` (12), `FRAME_WIDTH` (768), `AI_MAX_OUTPUT_TOKENS` (16000; o raciocínio do modelo conta nesse limite), `MAX_ATTEMPTS` (3), `STALE_SECONDS` (900), `POLL_MS` (5000), `TRACK_FPS` (5), `TRACK_MAX_SECONDS` (300), `TRACK_MIN_SCORE` (0.35), `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`/`VAPID_SUBJECT`, `FONT_FILE`, `LOGO_FILE`. O `Dockerfile` baixa o detector **YOLOX-s (Apache-2.0)** e define `PERSON_MODEL_PATH`/`PERSON_MODEL_FORMAT`; sem o modelo, o mapa de calor fica "indisponível" e o resto funciona. Também baixa o modelo de pose **RTMPose-m** (OpenMMLab, versão fixa) e define `POSE_MODEL_PATH`; opcionais `POSE_MIN_SCORE` (0.3), `POSE_FPS` (10), `POSE_WINDOW_S` (1). Sem o modelo, o card "Técnica do corpo" fica "indisponível". A licença dos pesos do RTMPose (treinados com bases de imagens de pesquisa) deve passar por revisão jurídica antes de divulgar em escala.

Segredos nunca vão para o repositório nem para o chat: cole direto no painel de cada serviço.

## Rodar localmente

Requer Node 22+ (o PC de desenvolvimento usa Node 26 LTS).

```sh
cd web && npm install && cp .env.example .env   # preencha as duas variáveis
npm run dev
```

Testes das regras puras (rodam sem rede):

```sh
node --test "supabase/tests/*.test.ts"
cd worker && node --test "tests/*.test.ts"
cd web && node --test "tests/*.test.ts"
```

Checagem de tipos: `npm run typecheck` em `web/` e `worker/`. O build da web (`npm run build`) não depende dela.

## Deploy

- **Site**: o push em `main` **não** publica sozinho. Publicar pela ferramenta deploy-site do conector Netlify a partir de uma cópia limpa (`git archive HEAD`); cada deploy gasta créditos da conta Netlify. Domínio `dataplay.ia.br` (registro.br), e-mail: ImprovMX (entrada) e Resend (envio).
- **Funções**: `supabase functions deploy <nome>` (o `stripe-webhook` precisa de `--no-verify-jwt`).
- **Migrations**: `supabase db push` ou SQL Editor. Sempre teste antes; produção tem usuários.
- **Worker**: Railway, Root Directory = `worker` (ver `docs/deploy-worker.md`).

## Pagamentos (Stripe)

- Preços ficam no Stripe; o banco guarda o `stripe_price_id` e o `price_cents` de exibição em `plans`. O checkout usa o preço do banco, nunca do cliente.
- Webhook (`stripe-webhook`), eventos: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `invoice.paid`, `customer.subscription.updated`, `customer.subscription.deleted`, `charge.refunded`.
- Créditos: Pro renova todo mês; pacotes valem 12 meses; Day Use vale 24 h e seus créditos expiram com o acesso.
- Reembolso encerra o Day Use, mas **não retira** créditos já concedidos.
- Stripe vale para o site. No app nativo, compras digitais exigirão a compra das lojas (Apple/Google).

## Custos

Veja `docs/cost-model.md` e a aba **Custos** do painel. Uso medido em produção (Sonnet 5.5, vídeo de celular em pé): ~18 mil tokens de entrada e ~3,4 mil de saída por análise, cerca de US$ 0,07.

## Limites conhecidos

- A análise usa quadros amostrados, não o vídeo contínuo. Velocidade do saque e contagem de golpes **ainda não são medidas**.
- A duração do vídeo vem do aparelho e não é reconferida no servidor (o tamanho é).
- Rastreamento exige câmera parada; jogadores pequenos, cortados ou ocultos podem não ser rastreados.
- O catálogo de raquetes (`racket_catalog`) começa vazio: sem ele, as alternativas são perfis de características, nunca modelos inventados.
- Pendentes para lançamento: exclusão de conta e exportação de dados (LGPD), termos de uso e política de privacidade, ativação do web push (VAPID).
