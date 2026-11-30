// Treinador virtual: valida cota diária do plano, monta o contexto do jogador no servidor e chama o provedor de IA.
import { admin, getUserId, json, preflight } from "../_shared/common.ts";
import { buildSystem, formatContext, MAX_HISTORY, trimHistory, validateMessage } from "../_shared/coach.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const userId = await getUserId(req);
  if (!userId) return json({ error: "unauthorized" }, 401);

  const body = await req.json().catch(() => ({}));
  const text = validateMessage(body.message);
  if (!text) return json({ error: "invalid_message" }, 400);
  if (Deno.env.get("AI_PROVIDER") !== "anthropic" || !Deno.env.get("AI_API_KEY") || !Deno.env.get("AI_MODEL")) {
    return json({ error: "internal" }, 500);
  }

  const db = admin();
  const { data: sub } = await db.from("subscriptions").select("plan_code").eq("user_id", userId).eq("status", "active")
    .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const { data: plan } = await db.from("plans").select("coach_daily_messages").eq("code", sub?.plan_code ?? "free").single();
  const limit = plan?.coach_daily_messages ?? 0;

  const { data: used } = await db.rpc("coach_consume_quota", { p_user: userId, p_limit: limit });
  if (used === null || used < 0) return json({ error: "quota_exceeded", limit }, 429);
  const refund = () => db.rpc("coach_refund_quota", { p_user: userId });

  try {
    let convId: string | null = typeof body.conversationId === "string" ? body.conversationId : null;
    if (convId) {
      const { data: c } = await db.from("ai_conversations").select("id").eq("id", convId).eq("user_id", userId).maybeSingle();
      if (!c) { await refund(); return json({ error: "not_found" }, 404); }
    } else {
      const { data: c, error } = await db.from("ai_conversations").insert({ user_id: userId, title: text.slice(0, 60) }).select("id").single();
      if (error) throw error;
      convId = c.id;
    }

    const { data: hist } = await db.from("ai_messages").select("role, content").eq("conversation_id", convId)
      .order("created_at", { ascending: false }).limit(MAX_HISTORY);
    const history = trimHistory((hist ?? []).reverse());

    const { data: profile } = await db.from("profiles").select("skill_level, dominant_hand, play_position, play_style, play_frequency, competition_level, injuries, injury_status, injury_notes, health_consent_at").eq("id", userId).maybeSingle();
    const { data: rows } = await db.from("analysis_results")
      .select("summary, strengths, improvement_areas, confidence_notes, analysis_jobs(title)")
      .eq("user_id", userId).order("created_at", { ascending: false }).limit(3);
    const results = (rows ?? []).map((r: any) => ({ ...r, title: r.analysis_jobs?.title }));

    const { data: racket } = await db.from("racket_profiles").select("brand, model, shape, balance, weight_grams, evaluation").eq("user_id", userId).order("updated_at", { ascending: false }).limit(1).maybeSingle();

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": Deno.env.get("AI_API_KEY")!, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        // O modelo raciocina antes de responder e esse raciocínio conta no max_tokens: com 700 a resposta saía cortada.
        // effort "low" deixa o raciocínio curto (chat); o tamanho da resposta é limitado pelo prompt (~150 palavras).
        model: Deno.env.get("AI_MODEL"), max_tokens: 4000, output_config: { effort: "low" }, system: buildSystem(formatContext(profile, results, racket)),
        messages: [...history, { role: "user", content: text }],
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`ai_${res.status}`);
    const out = await res.json();
    const reply = (out.content ?? []).filter((b: any) => b.type === "text").map((b: any) => b.text).join("\n").trim();
    if (!reply) throw new Error("ai_empty");
    if (out.stop_reason === "max_tokens") console.error("coach-chat truncada", out.usage?.output_tokens);

    const now = Date.now();
    const { error: saveErr } = await db.from("ai_messages").insert([
      { conversation_id: convId, user_id: userId, role: "user", content: text, created_at: new Date(now).toISOString() },
      { conversation_id: convId, user_id: userId, role: "assistant", content: reply.slice(0, 8000), created_at: new Date(now + 1).toISOString() },
    ]);
    if (saveErr) throw saveErr;
    return json({ conversationId: convId, reply, used, limit });
  } catch (e) {
    await refund(); // falha nossa ou do provedor: a mensagem não conta na cota
    console.error("coach-chat", e instanceof Error ? e.message : "erro");
    return json({ error: "ai_unavailable" }, 502);
  }
});
