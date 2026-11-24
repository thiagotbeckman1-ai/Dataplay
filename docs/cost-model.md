# DataPlay — custo de IA por informação analisada × preço ao usuário

Preços de IA conferidos em **24/11/2026** em platform.claude.com/docs/en/about-claude/pricing (USD por milhão de tokens, entrada / saída):

| Modelo | Entrada | Saída | Lote (−50%) |
|---|---|---|---|
| Haiku 5.5 (prompt até 100 mil tokens) | 0,10 | 0,50 | 0,05 / 0,25 |
| Sonnet 5.5 | 2 | 10 | 1 / 5 |
| Opus 5.5 | 4 | 20 | 2 / 10 |
| Fable 5.2 | 8 | 40 | 4 / 20 |

Preços mudam: reconfira antes de fixar o valor dos planos. A fonte única no código é `web/src/lib/cost.ts` (`MODEL_PRICES`).

## O que é "uma informação analisada"
Hoje a unidade que consome IA é a **análise de vídeo**: o worker amostra até 12 quadros (largura 768 px) e envia ao modelo com um texto fixo. Há uma segunda unidade menor, a **mensagem ao treinador** (contexto do servidor + pergunta). Raquete (foto) é uma terceira, ainda não medida.

Tokens de uma imagem ≈ largura × altura ÷ 750 (regra de bolso; a contagem real vem do campo `usage` da resposta da API, que o worker agora grava em `analysis_usage`).

| Item | Quadro | Entrada | Saída |
|---|---|---|---|
| Vídeo deitado, 12 quadros | 443 tokens | ≈ 6,7 mil | ≈ 2 mil (estimativa) |
| Vídeo em pé (celular), 12 quadros | 1.398 tokens | ≈ 18,2 mil | ≈ 2 mil (estimativa) |
| Mensagem ao treinador | — | ≈ 3 mil (estimativa) | ≈ 0,5 mil (estimativa) |

**Vídeo em pé custa ~2,7× mais entrada que deitado.** Como a maioria grava no celular, o caso em pé é o que deve guiar o preço. Reduzir a largura do quadro (`FRAME_WIDTH`) é a alavanca mais forte de custo, mas precisa ser validada contra a qualidade da análise.

## Custo de IA por unidade (cálculo, não medição)

| Modelo | Análise deitada | Análise em pé | Em pé, lote |
|---|---|---|---|
| Haiku 5.5 | US$ 0,0017 | US$ 0,0028 | — |
| **Sonnet 5.5** (padrão atual) | US$ 0,033 | **US$ 0,056** | US$ 0,028 |
| Opus 5.5 | US$ 0,067 | US$ 0,113 | — |

Mensagem ao treinador no Sonnet 5.5: ≈ US$ 0,011 (Haiku: ≈ US$ 0,0006).

Troque de modelo só depois de comparar a **qualidade** em vídeos reais; o Haiku é ~20× mais barato, mas isso não foi testado aqui.

## Do custo ao preço
Por assinante, por mês:

```
custo     = análises × custoIA × (1 + falhas + reprocessos) + msgsTreinador × custoMsg + armazenamento + infra fixa
preço mín = (custo + taxa fixa do gateway) ÷ (1 − % gateway − % impostos − margem alvo)
preço por crédito = custo por análise ÷ créditos por análise ÷ (1 − % gateway − % impostos − margem alvo)
```

Falhas gastam IA e devolvem o crédito, então entram no custo sem entrar na receita. Os créditos já refletem isso: `analysis_costs.credits` define quantos créditos uma análise consome.

**Exemplo ilustrativo** (dólar R$ 5,50 de exemplo; 8 análises e 30 mensagens/mês; 10% de falha+reprocesso; Sonnet 5.5, vídeo em pé): IA ≈ US$ 0,83 ≈ **R$ 4,5 por assinante/mês**. Para 60% de margem, sem gateway, impostos, armazenamento ou infra, o piso seria ≈ R$ 11/mês. Com taxas reais o piso sobe: **preencha taxa do gateway, impostos, armazenamento (Supabase Storage) e infra com seus valores** na aba Custos.

## Onde usar no app
Aba **Custos** do painel (só administradores): mostra médias **reais** de tokens por análise (últimos 30 dias, de `analysis_usage`) quando houver, ou a estimativa pelos parâmetros; calcula margem, preço mínimo do plano e preço mínimo por crédito. Nada é gravado: é uma calculadora.

## Riscos de custo a vigiar
- Vídeos longos não aumentam o custo de IA (o número de quadros é fixo), mas aumentam armazenamento e processamento do worker.
- Uso do treinador cresce com o engajamento: a cota diária por plano (`plans.coach_daily_messages`) é o freio.
- No Haiku 5.5 os preços sobem 5× para prompts acima de 100 mil tokens; não ocorre com 12 quadros, mas valeria alerta se o número de quadros crescer muito.
- Taxas de app store (30%, ou 15% em programas reduzidos) incidem se houver cobrança dentro do app nativo; no PWA/site vale só o gateway. Confirme as condições vigentes antes de decidir.
