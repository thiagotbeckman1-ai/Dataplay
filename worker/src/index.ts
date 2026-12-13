import { createClient } from "@supabase/supabase-js";
import { createAnalyzer } from "./ai";
import { loadConfig } from "./config";
import { PipelineError } from "./errors";
import { log } from "./log";
import { runPipeline } from "./pipeline";
import { claimJob, failJob } from "./queue";
import { expireCreditPacks, purgeExpiredVideos, purgeOldHighlightFiles, sendTrainingReminders } from "./retention";
import { makeStorage } from "./storage";
import { flushNotifications, pushConfigFromEnv } from "./notify";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const cfg = loadConfig();
  const db = createClient(cfg.supabaseUrl, cfg.serviceKey, { auth: { persistSession: false } });
  const store = makeStorage(db, cfg);
  const analyzer = createAnalyzer(cfg);
  let stop = false;
  for (const s of ["SIGTERM", "SIGINT"] as const) process.on(s, () => { stop = true; });
  log("worker_started", { workerId: cfg.workerId, provider: cfg.ai.provider, model: cfg.ai.model, maxFrames: cfg.maxFrames });

  const push = pushConfigFromEnv();
  log("push_status", { enabled: !!push });
  await purgeOldHighlightFiles(store); // o recurso "vídeo para redes" foi retirado: apaga os arquivos que sobraram
  let lastSweep = 0, lastPurge = 0, lastNotify = 0;
  while (!stop) {
    const now = Date.now();
    try {
      if (now - lastSweep > 5 * 60_000) { lastSweep = now; const { data } = await db.rpc("sweep_stale_uploads", { p_minutes: 60 }); if (data) log("uploads_swept", { count: data }); }
      if (now - lastPurge > 60 * 60_000) { lastPurge = now; await purgeExpiredVideos(db, store); await expireCreditPacks(db); await sendTrainingReminders(db); }

      if (now - lastNotify > 10_000) { lastNotify = now; await flushNotifications(db, push); }

      const job = await claimJob(db, cfg);
      if (!job) { await sleep(cfg.pollMs); continue; }
      log("job_claimed", { jobId: job.id, attempt: job.attempts });
      try {
        await runPipeline(job, { db, store, analyzer, cfg });
      } catch (e) {
        const pe = e instanceof PipelineError ? e : new PipelineError("unexpected", "Erro inesperado no processamento", true);
        log("job_failed", { jobId: job.id, code: pe.code, retryable: pe.retryable });
        await failJob(db, cfg, job.id, pe);
      }
    } catch (e) {
      log("loop_error", { message: e instanceof Error ? e.message : "erro" });
      await sleep(cfg.pollMs);
    }
  }
  log("worker_stopped");
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
