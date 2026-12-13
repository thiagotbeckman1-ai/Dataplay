# CLAUDE.md — DataPlay

Guia para o Claude Code trabalhar neste repositório. Leia o `README.md` para a visão de produto e as variáveis de ambiente.

## Contexto
- App de análise de vídeo de beach tennis. Idioma do produto, do código comentado e dos commits: **português do Brasil**.
- **Lançamento atual: web PWA** (`web/`). O app nativo (`app/`, `src/`, Expo) está **pausado**: não mexer nele, a não ser que o usuário peça.
- O desenvolvimento começou no chat do Claude; o histórico de decisões está nos commits e no README.

## Arquitetura
- `web/`: React 18 + Vite + TS + React Query + react-router. Telas em `src/pages`, componentes em `src/components`, consultas em `src/lib/queries.ts`, chamadas às funções em `src/lib/api.ts` (`callFunction`, `ERROR_TEXT`).
- `supabase/migrations/`: SQL numerado `NNNN_nome.sql` (próximo número = maior + 1). RLS em tudo; escrita sensível só por service role.
- `supabase/functions/`: Edge Functions Deno, uma pasta por função, helpers em `_shared/` (`common.ts`: `admin()`, `getUserId()`, `json()`, `preflight()`, `BUCKET()`).
- `worker/`: Node + tsx + ffmpeg. Loop em `src/index.ts`; pipeline de análise em `src/pipeline.ts`; esqueleto (pose) em `src/pose.ts` e `src/poseRun.ts`; rastreamento em `court.ts`, `tracker.ts`, `movement.ts`, `detector.ts`, `measure.ts`.
- Módulos puros compartilhados (`court.ts`, `athlete.ts`): editar em `worker/src` e copiar com `scripts/sync-shared.sh` (no Windows, use o Git Bash).

## Serviços e IDs (não são segredos)
- GitHub: `thiagotbeckman1-ai/Dataplay` (público), branch `main`.
- Supabase: projeto **DataPlay**, ref `kskvjuyiqgofeanlmnsn` (região us-east-2). O projeto "SearchIN" é **outro produto**: nunca altere.
- Site: **https://dataplay.ia.br** (Netlify, projeto `dataplaybeachtenis`; `www` redireciona). Deploy NÃO é automático no push: usar a ferramenta deploy-site do conector Netlify numa cópia limpa (`git archive HEAD`); cada deploy gasta créditos da conta Netlify.
- Domínio `dataplay.ia.br` no registro.br (modo avançado): A → 75.2.60.5, CNAME www → dataplaybeachtenis.netlify.app, e-mail de entrada pelo ImprovMX (encaminha `*@dataplay.ia.br`), envio pelo Resend (DKIM `resend._domainkey`, CNAMEs `send`/`rsend`).
- Contato público (Termos/Privacidade): `contato@dataplay.ia.br`.
- Railway: projeto `zippy-bravery` (worker, Root Directory `worker`).
- Stripe: produtos com `metadata.app = "dataplay"`; `plans.stripe_price_id` guarda o preço de cada plano.
- IA: Anthropic (`AI_MODEL`, padrão `claude-sonnet-5-5`).

## Regras do projeto
1. **Nunca aplicar migration, publicar Edge Function, mudar segredo ou alterar dados no Supabase de produção sem confirmação explícita do usuário** naquele momento. Consultas de leitura são permitidas.
2. Nunca alterar o Stripe em modo live, nem o Railway/Netlify (deploy, variáveis), sem confirmação.
3. Segredos (service role, chaves de API, webhook secret, VAPID privado) nunca no repositório nem no chat: o usuário cola no painel do serviço.
4. Toda tabela nova precisa de `grant` explícito para `authenticated` e `service_role` (o projeto não concede por padrão) e de RLS com policy.
5. Toda função `security definer` precisa de `set search_path = public` e de `revoke ... from public, anon` (e `authenticated`, se for só do servidor).
6. Edge Functions validam o usuário com `getUserId(req)` e filtram por `user_id` em toda consulta com service role.
7. Erros de `db.rpc(...)`/`db.from(...)` vêm em `{ error }`, não lançam: sempre conferir quando o resultado importa (créditos, pagamentos).
8. Sem custo variável escondido: recurso que chama IA ou serviço pago precisa de limite (cota diária ou créditos). Voz do treinador = ditado do navegador/teclado, sem servidor.
9. Honestidade dos dados: métrica só aparece como calculada se o código a calculou; a IA não inventa números.
10. Commits pequenos, mensagem em português descrevendo o que mudou para o usuário.

## Verificação antes de entregar
```sh
node --test "supabase/tests/*.test.ts"
(cd worker && node --test "tests/*.test.ts" && npx tsc --noEmit)
(cd web && node --test "tests/*.test.ts" && npx tsc --noEmit && npm run build)
```
O CI (`.github/workflows/ci.yml`) roda o mesmo. A checagem de tipos da web ainda tem erros antigos (não bloqueia o deploy); não introduza novos.

## Ambiente local
- Windows 10, Node 26 LTS em `C:\Program Files\nodejs` (no Git Bash, adicione ao PATH se `node` não for encontrado).
- Não há Python nem a CLI do Supabase instalados; use as ferramentas MCP do Supabase ou o painel.
