#!/bin/sh
# Copia os módulos puros compartilhados (fonte da verdade: worker/src) para o app e a função do Supabase.
set -e
cd "$(dirname "$0")/.."
cp worker/src/court.ts supabase/functions/_shared/court.ts
cp worker/src/court.ts web/src/lib/court.ts
cp worker/src/athlete.ts supabase/functions/_shared/athlete.ts
echo "ok"
