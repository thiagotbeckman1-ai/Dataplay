// Transcreve um áudio curto (pergunta ao treinador) para texto. O áudio NÃO é guardado: é enviado ao provedor e descartado.
// Precisa do segredo OPENAI_API_KEY (opcional: OPENAI_TRANSCRIBE_MODEL, padrão "whisper-1").
import { getUserId, json, preflight } from "../_shared/common.ts";

const MAX_BYTES = 3 * 1024 * 1024;
const EXT: Record<string, string> = { "audio/mp4": "m4a", "audio/aac": "m4a", "audio/x-m4a": "m4a", "audio/webm": "webm", "audio/ogg": "ogg", "audio/mpeg": "mp3", "audio/wav": "wav" };

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const userId = await getUserId(req);
  if (!userId) return json({ error: "unauthorized" }, 401);

  const body = await req.json().catch(() => ({}));
  const mime = String(body.mime ?? "").split(";")[0].trim().toLowerCase();
  if (!EXT[mime] || typeof body.audio !== "string" || !body.audio) return json({ error: "invalid_audio" }, 400);
  const key = Deno.env.get("OPENAI_API_KEY");
  if (!key) return json({ error: "transcribe_unavailable" }, 503);

  let bytes: Uint8Array;
  try { bytes = Uint8Array.from(atob(body.audio), (c) => c.charCodeAt(0)); } catch { return json({ error: "invalid_audio" }, 400); }
  if (bytes.length > MAX_BYTES) return json({ error: "audio_too_large" }, 413);

  const form = new FormData();
  form.append("file", new File([bytes], `pergunta.${EXT[mime]}`, { type: mime }));
  form.append("model", Deno.env.get("OPENAI_TRANSCRIBE_MODEL") ?? "whisper-1");
  form.append("language", "pt");
  form.append("prompt", "Pergunta sobre beach tennis: saque, devolução, voleio, smash, defesa, raquete, posicionamento.");
  const res = await fetch("https://api.openai.com/v1/audio/transcriptions", { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: form });
  if (!res.ok) { console.error("transcribe", res.status); return json({ error: "transcribe_failed" }, 502); }
  const out = await res.json().catch(() => null);
  const text = String(out?.text ?? "").trim().slice(0, 1000);
  if (!text) return json({ error: "no_speech" }, 422);
  return json({ text });
});
