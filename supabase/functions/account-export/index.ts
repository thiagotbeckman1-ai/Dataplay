// "Baixar meus dados" (LGPD, art. 18, II e V): devolve em JSON tudo o que o app guarda sobre o usuário.
// Vídeos e fotos não vão no arquivo (são grandes e o app já permite ver/baixar); o JSON lista quais existem.
import { admin, getUserId, json, preflight } from "../_shared/common.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const userId = await getUserId(req);
  if (!userId) return json({ error: "unauthorized" }, 401);
  const db = admin();

  const { data: u } = await db.auth.admin.getUserById(userId);
  const sel = async (table: string, cols: string, key = "user_id") => {
    const { data, error } = await db.from(table).select(cols).eq(key, userId).limit(5000);
    if (error) throw new Error(`${table}: ${error.code}`);
    return data ?? [];
  };
  try {
    const out = {
      gerado_em: new Date().toISOString(),
      conta: { email: u.user?.email, criada_em: u.user?.created_at, ultimo_login: u.user?.last_sign_in_at, termos_aceitos: u.user?.user_metadata?.terms_version ?? null },
      perfil: (await sel("profiles", "*", "id"))[0] ?? null,
      creditos: (await sel("credit_accounts", "available_credits, reserved_credits, updated_at"))[0] ?? null,
      movimentacoes_de_credito: await sel("credit_transactions", "amount, transaction_type, description, created_at, expires_at"),
      assinaturas: await sel("subscriptions", "plan_code, status, starts_at, expires_at, created_at"),
      videos_enviados: await sel("videos", "original_filename, mime_type, file_size_bytes, duration_seconds, upload_status, retention_expires_at, created_at"),
      analises: await sel("analysis_jobs", "id, title, status, created_at, completed_at, error_message"),
      resultados: await sel("analysis_results", "analysis_job_id, summary, strengths, improvement_areas, technical_findings, tactical_findings, exercises, metrics, confidence_notes, created_at"),
      videos_de_melhores_momentos: await sel("highlight_videos", "analysis_job_id, status, style, voice, moments, created_at, expires_at"),
      conversas_com_o_treinador: await sel("ai_conversations", "id, title, created_at"),
      mensagens_ao_treinador: await sel("ai_messages", "conversation_id, role, content, created_at"),
      raquetes: await sel("racket_profiles", "brand, model, shape, balance, weight_grams, specifications, evaluation, created_at"),
      metas: await sel("athlete_goals", "kind, skill, target, baseline, created_at, achieved_at"),
      planos_de_treino: await sel("training_plans", "title, sessions_per_week, items, status, created_at"),
      treinos_registrados: await sel("training_checkins", "done_at, items_done, difficulty, note"),
      avisos: await sel("notifications", "title, body, created_at, read_at"),
    };
    return json(out);
  } catch (e) {
    console.error("account-export", e instanceof Error ? e.message : "erro");
    return json({ error: "internal" }, 500);
  }
});
