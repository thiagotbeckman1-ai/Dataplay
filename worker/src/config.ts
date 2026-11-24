import { PipelineError } from "./errors";

const REQUIRED = [
  "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_R2_BUCKET",
  "CLOUDFLARE_R2_ACCESS_KEY_ID", "CLOUDFLARE_R2_SECRET_ACCESS_KEY", "AI_PROVIDER", "AI_API_KEY", "AI_MODEL",
] as const;

export type Config = ReturnType<typeof loadConfig>;

export function loadConfig(env = process.env) {
  const missing = REQUIRED.filter((k) => !env[k]);
  if (missing.length) throw new Error(`Variáveis de ambiente ausentes: ${missing.join(", ")}`);
  const num = (k: string, d: number) => { const v = Number(env[k] ?? d); if (!Number.isFinite(v) || v <= 0) throw new Error(`${k} inválida`); return v; };
  return {
    supabaseUrl: env.SUPABASE_URL!, serviceKey: env.SUPABASE_SERVICE_ROLE_KEY!,
    r2: { accountId: env.CLOUDFLARE_ACCOUNT_ID!, bucket: env.CLOUDFLARE_R2_BUCKET!, accessKeyId: env.CLOUDFLARE_R2_ACCESS_KEY_ID!, secretAccessKey: env.CLOUDFLARE_R2_SECRET_ACCESS_KEY! },
    ai: { provider: env.AI_PROVIDER!, apiKey: env.AI_API_KEY!, model: env.AI_MODEL!, maxOutputTokens: num("AI_MAX_OUTPUT_TOKENS", 2500), timeoutMs: num("AI_TIMEOUT_MS", 120_000) },
    workerId: env.WORKER_ID ?? `worker-${process.pid}`,
    maxFrames: num("MAX_FRAMES", 12), frameWidth: num("FRAME_WIDTH", 768),
    maxVideoBytes: num("MAX_VIDEO_BYTES", 600 * 1024 * 1024),
    pollMs: num("POLL_MS", 5000), maxAttempts: num("MAX_ATTEMPTS", 3), staleSeconds: num("STALE_SECONDS", 900),
  };
}
export { PipelineError };
