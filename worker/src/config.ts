import { PipelineError } from "./errors";

const REQUIRED = [
  "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "AI_PROVIDER", "AI_API_KEY", "AI_MODEL",
] as const;

export type Config = ReturnType<typeof loadConfig>;

export function loadConfig(env = process.env) {
  const missing = REQUIRED.filter((k) => !env[k]);
  if (missing.length) throw new Error(`Variáveis de ambiente ausentes: ${missing.join(", ")}`);
  const num = (k: string, d: number) => { const v = Number(env[k] ?? d); if (!Number.isFinite(v) || v <= 0) throw new Error(`${k} inválida`); return v; };
  return {
    supabaseUrl: env.SUPABASE_URL!, serviceKey: env.SUPABASE_SERVICE_ROLE_KEY!,
    storageBucket: env.STORAGE_BUCKET ?? "dataplay",
    ai: { provider: env.AI_PROVIDER!, apiKey: env.AI_API_KEY!, model: env.AI_MODEL!, maxOutputTokens: num("AI_MAX_OUTPUT_TOKENS", 16000), timeoutMs: num("AI_TIMEOUT_MS", 120_000) },
    workerId: env.WORKER_ID ?? `worker-${process.pid}`,
    maxFrames: num("MAX_FRAMES", 12), frameWidth: num("FRAME_WIDTH", 768),
    maxVideoBytes: num("MAX_VIDEO_BYTES", 600 * 1024 * 1024),
    tracking: { modelPath: env.PERSON_MODEL_PATH || undefined, format: env.PERSON_MODEL_FORMAT || "yolox", fps: num("TRACK_FPS", 5), maxSeconds: num("TRACK_MAX_SECONDS", 300), minScore: Number(env.TRACK_MIN_SCORE ?? 0.3) },
    pose: { modelPath: env.POSE_MODEL_PATH || undefined, minScore: Number(env.POSE_MIN_SCORE ?? 0.3), fps: num("POSE_FPS", 10), windowS: num("POSE_WINDOW_S", 1) },
    pollMs: num("POLL_MS", 5000), maxAttempts: num("MAX_ATTEMPTS", 3), staleSeconds: num("STALE_SECONDS", 900),
  };
}
export { PipelineError };
