# Hospedar o worker (Railway)

O worker busca vídeos `queued`, extrai quadros com ffmpeg, chama a IA e grava o resultado. Sem ele hospedado, as análises ficam "na fila" e o treinador não é liberado.

1. Crie conta em railway.com e escolha **New Project → Deploy from GitHub repo** → `thiagotbeckman1-ai/Dataplay`.
2. Em **Settings → Source**, defina **Root Directory = `worker`** (o `Dockerfile` instala ffmpeg).
3. Em **Variables**, cole (você mesmo, nunca em chat):
   - `SUPABASE_URL` = https://kskvjuyiqgofeanlmnsn.supabase.co
   - `SUPABASE_SERVICE_ROLE_KEY` (Supabase → Settings → API → service_role)
   - `AI_PROVIDER=anthropic`, `AI_MODEL=claude-sonnet-5-5`, `AI_API_KEY`
   - Opcionais: `STORAGE_BUCKET=dataplay`, `MAX_FRAMES=12`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`
4. Não precisa de domínio nem porta (é um processo em segundo plano). Deploy → veja **Logs**.
5. Mapa de calor: o `Dockerfile` já baixa o detector YOLOX-s (Apache-2.0, uso comercial permitido) e define `PERSON_MODEL_PATH`. Se o download falhar no build, a análise roda normalmente e o mapa aparece como indisponível.
6. Custo aproximado: plano Hobby da Railway (~US$5/mês incluindo uso); o worker ocioso consome pouco.
