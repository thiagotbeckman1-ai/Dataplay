// Gera UMA vez os áudios das frases de narração (por voz e estilo) e guarda no Storage: voices/<voz>/<estilo>/<chave>.mp3
// Uso: ELEVENLABS_API_KEY=... VOICE_MASCULINA_ID=... VOICE_FEMININA_ID=... SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npx tsx scripts/gen-voices.ts
// Use somente vozes da biblioteca do provedor com licença comercial (nunca clone a voz de uma pessoa real sem autorização).
import { createClient } from "@supabase/supabase-js";
import { PHRASES, type StyleId } from "../src/highlights/styles.ts";

const need = (k: string) => { const v = process.env[k]; if (!v) { console.error(`Falta ${k}`); process.exit(1); } return v; };
const key = need("ELEVENLABS_API_KEY");
const voices = { masculina: need("VOICE_MASCULINA_ID"), feminina: need("VOICE_FEMININA_ID") } as const;
const db = createClient(need("SUPABASE_URL"), need("SUPABASE_SERVICE_ROLE_KEY"));
const bucket = db.storage.from(process.env.STORAGE_BUCKET ?? "dataplay");
// narrador: expressivo; cinematográfico: grave e pausado; coach: calmo
const SETTINGS: Record<StyleId, { stability: number; similarity_boost: number; style: number }> = {
  narrador: { stability: 0.3, similarity_boost: 0.8, style: 0.7 },
  cinematico: { stability: 0.6, similarity_boost: 0.8, style: 0.3 },
  coach: { stability: 0.75, similarity_boost: 0.8, style: 0.1 },
};

for (const [voice, id] of Object.entries(voices)) {
  for (const [style, table] of Object.entries(PHRASES) as [StyleId, Record<string, string>][]) {
    for (const [k, text] of Object.entries(table)) {
      const path = `voices/${voice}/${style}/${k}.mp3`;
      const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${id}?output_format=mp3_44100_128`, {
        method: "POST", headers: { "xi-api-key": key, "content-type": "application/json" },
        body: JSON.stringify({ text, model_id: "eleven_multilingual_v2", language_code: "pt", voice_settings: SETTINGS[style] }),
      });
      if (!res.ok) { console.error("falhou", path, res.status); continue; }
      const { error } = await bucket.upload(path, Buffer.from(await res.arrayBuffer()), { contentType: "audio/mpeg", upsert: true });
      console.log(error ? `erro ao guardar ${path}` : `ok ${path}`);
    }
  }
}
