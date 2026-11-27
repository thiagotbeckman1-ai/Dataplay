import { useQuery } from "@tanstack/react-query";
import { supabase } from "./supabase";

const must = <T,>(r: { data: T | null; error: unknown }) => { if (r.error) throw r.error; return r.data as T; };

export const useProfile = () => useQuery({ queryKey: ["profile"], queryFn: async () => must(await supabase.from("profiles").select("*").single()) });
export const useCredits = () => useQuery({ queryKey: ["credits"], queryFn: async () => must(await supabase.from("credit_accounts").select("available_credits, reserved_credits").single()) });
export const useAnalysisCost = (type: string) => useQuery({ queryKey: ["cost", type], queryFn: async () => must(await supabase.from("analysis_costs").select("credits").eq("analysis_type", type).single()).credits as number });
export const useLedger = () => useQuery({ queryKey: ["ledger"], queryFn: async () => must(await supabase.from("credit_transactions").select("id, amount, transaction_type, description, created_at").order("created_at", { ascending: false }).limit(100)) });

export const usePlan = () => useQuery({
  queryKey: ["plan"],
  queryFn: async () => {
    const { data: sub } = await supabase.from("subscriptions").select("plan_code").eq("status", "active")
      .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`).order("created_at", { ascending: false }).limit(1).maybeSingle();
    return must(await supabase.from("plans").select("*").eq("code", sub?.plan_code ?? "free").single());
  },
});

export const useJobs = (limit?: number) => useQuery({
  queryKey: ["jobs", limit ?? "all"],
  queryFn: async () => {
    let q = supabase.from("analysis_jobs").select("id, title, status, progress, created_at").order("created_at", { ascending: false });
    if (limit) q = q.limit(limit);
    return must(await q);
  },
});

/** Contagem de achados por análise concluída (dados reais de analysis_results). */
export const useFindingCounts = () => useQuery({
  queryKey: ["finding-counts"],
  queryFn: async () => {
    const rows = must(await supabase.from("analysis_results").select("id, analysis_job_id, strengths, improvement_areas, created_at, analysis_jobs(title)").order("created_at"));
    return (rows as any[]).map((r) => ({
      id: r.id as string, job: r.analysis_job_id as string, title: (r.analysis_jobs?.title ?? "Análise") as string, date: r.created_at as string,
      strengths: Array.isArray(r.strengths) ? r.strengths.length : 0,
      improvements: Array.isArray(r.improvement_areas) ? r.improvement_areas.length : 0,
      sList: (Array.isArray(r.strengths) ? r.strengths : []) as unknown[], iList: (Array.isArray(r.improvement_areas) ? r.improvement_areas : []) as unknown[],
    }));
  },
});

/** Sugestões reais da análise concluída mais recente (exercícios e oportunidades). */
export const useLatestSuggestions = () => useQuery({
  queryKey: ["suggestions"],
  queryFn: async () => {
    const { data, error } = await supabase.from("analysis_results").select("exercises, improvement_areas").order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (error) throw error;
    const txt = (x: unknown) => (typeof x === "string" ? x : (x as { text?: string; title?: string; description?: string })?.text ?? [(x as { title?: string })?.title, (x as { description?: string })?.description].filter(Boolean).join(": "));
    return { exercises: ((data?.exercises as unknown[]) ?? []).map(txt).filter(Boolean), improvements: ((data?.improvement_areas as unknown[]) ?? []).map(txt).filter(Boolean) };
  },
});

export const useRacket = () => useQuery({
  queryKey: ["racket"],
  queryFn: async () => {
    const { data, error } = await supabase.from("racket_profiles").select("*").order("updated_at", { ascending: false }).limit(1).maybeSingle();
    if (error) throw error; return data;
  },
});

export const useRackets = () => useQuery({
  queryKey: ["racket", "all"],
  queryFn: async () => {
    const { data, error } = await supabase.from("racket_profiles").select("*").order("created_at", { ascending: false }).limit(50);
    if (error) throw error; return data ?? [];
  },
});

export const usePlans = () => useQuery({
  queryKey: ["plans"],
  queryFn: async () => must(await supabase.from("plans").select("code, name, kind, monthly_credits, max_video_mb, max_video_seconds, coach_daily_messages, duration_hours, price_cents, validity_days").eq("active", true).order("price_cents", { nullsFirst: true })),
});

export const useSubscription = () => useQuery({
  queryKey: ["subscription"],
  queryFn: async () => {
    const { data, error } = await supabase.from("subscriptions").select("plan_code, status, starts_at, expires_at")
      .eq("status", "active").or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (error) throw error; return data;
  },
});

// ===== Notificações =====
export const useNotifications = () => useQuery({
  queryKey: ["notifications"],
  queryFn: async () => must(await supabase.from("notifications").select("id, kind, title, body, url, read_at, created_at").order("created_at", { ascending: false }).limit(50)),
  refetchInterval: 30_000,
});
export const useUnreadCount = () => useQuery({
  queryKey: ["unread"],
  queryFn: async () => {
    const { count, error } = await supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
    if (error) throw error; return count ?? 0;
  },
  refetchInterval: 30_000,
});

// ===== Admin (SearchIN) — as funções falham com "forbidden" para quem não é admin =====
export const useIsAdmin = () => useQuery({
  queryKey: ["is-admin"], staleTime: 5 * 60_000,
  queryFn: async () => { const { data, error } = await supabase.rpc("is_admin"); if (error) return false; return data === true; },
});
const rpc = async <T,>(fn: string, args?: Record<string, unknown>) => must(await supabase.rpc(fn, args) as { data: T | null; error: unknown });
export type AdminOverview = { users_total: number; users_new_7d: number; users_new_30d: number; active_7d: number; active_30d: number; paying: number; jobs_total: number; jobs_completed: number; jobs_failed: number; credits_consumed_30d: number; coach_messages_30d: number };
export type AdminFunnel = { signed_up: number; created_job: number; completed_job: number; returned: number };
export type AdminUser = { user_id: string; email_masked: string | null; display_name: string | null; joined_at: string; plan: string; jobs: number; completed: number; credits_consumed: number; last_activity: string | null };
export type UsageDay = { day: string; analyses: number; frames: number; input_tokens: number; output_tokens: number };
export const useAdminOverview = (on: boolean) => useQuery({ queryKey: ["adm-overview"], enabled: on, queryFn: () => rpc<AdminOverview>("admin_overview") });
export const useAdminFunnel = (days: number, on: boolean) => useQuery({ queryKey: ["adm-funnel", days], enabled: on, queryFn: () => rpc<AdminFunnel>("admin_funnel", { p_days: days }) });
export const useAdminDaily = (days: number, on: boolean) => useQuery({ queryKey: ["adm-daily", days], enabled: on, queryFn: () => rpc<{ day: string; signups: number; jobs: number }[]>("admin_signups_daily", { p_days: days }) });
export const useAdminPlans = (on: boolean) => useQuery({ queryKey: ["adm-plans"], enabled: on, queryFn: () => rpc<{ plan: string; users: number }[]>("admin_plan_breakdown") });
export const useAdminUsers = (search: string, on: boolean) => useQuery({ queryKey: ["adm-users", search], enabled: on, queryFn: () => rpc<AdminUser[]>("admin_user_list", { p_search: search || null, p_limit: 50, p_offset: 0 }) });
export const useAdminUsage = (days: number, on: boolean) => useQuery({ queryKey: ["adm-usage", days], enabled: on, queryFn: () => rpc<UsageDay[]>("admin_usage_daily", { p_days: days }) });
export const useAnalysisCosts = () => useQuery({ queryKey: ["analysis-costs"], queryFn: async () => must(await supabase.from("analysis_costs").select("analysis_type, credits")) });

/** Mapas de calor calculados de todas as análises concluídas (para o histórico na Home). */
export const useHeatHistory = () => useQuery({
  queryKey: ["heat-history"],
  queryFn: async () => {
    const rows = must(await supabase.from("analysis_results").select("analysis_job_id, metrics, created_at, analysis_jobs(title)").order("created_at", { ascending: false }).limit(60));
    return (rows as any[]).flatMap((r) => {
      const h = r.metrics?.court_heatmap;
      const data = h?.status === "calculated" ? h.data : null;
      return data?.seconds?.length ? [{ job: r.analysis_job_id as string, title: (r.analysis_jobs?.title ?? "Análise") as string, date: r.created_at as string, data: data as { cols: number; rows: number; cell_m: number; seconds: number[][] } }] : [];
    });
  },
});

/** Histórico de análises concluídas com habilidades e zonas (para evolução, metas e raquete ideal). */
export const useAnalysisHistory = () => useQuery({
  queryKey: ["analysis-history"],
  queryFn: async () => {
    const rows = must(await supabase.from("analysis_results").select("analysis_job_id, strengths, improvement_areas, metrics, created_at, analysis_jobs(title)").order("created_at"));
    return (rows as any[]).map((r) => {
      const h = r.metrics?.court_heatmap;
      return {
        job: r.analysis_job_id as string, date: r.created_at as string, title: (r.analysis_jobs?.title ?? "Análise") as string,
        strengths: r.strengths as unknown, improvements: r.improvement_areas as unknown,
        heat: (h?.status === "calculated" && h.data?.seconds?.length ? h.data : null) as { cols: number; rows: number; cell_m?: number; seconds: number[][] } | null,
      };
    });
  },
});

export const useGoals = () => useQuery({
  queryKey: ["goals"],
  queryFn: async () => must(await supabase.from("athlete_goals").select("*").order("created_at", { ascending: false })) as import("./evolution").Goal[],
});

export const useActivePlan = () => useQuery({
  queryKey: ["training-plan"],
  queryFn: async () => {
    const { data, error } = await supabase.from("training_plans").select("*").eq("status", "active").maybeSingle();
    if (error) throw error;
    return data as null | { id: string; title: string; sessions_per_week: number; items: { id: string; text: string }[]; remind: boolean; source_job: string | null; created_at: string };
  },
});

export const useCheckins = (planId?: string) => useQuery({
  queryKey: ["training-checkins", planId], enabled: !!planId,
  queryFn: async () => must(await supabase.from("training_checkins").select("id, done_at, items_done, difficulty, note").eq("plan_id", planId!).order("done_at", { ascending: false }).limit(120)) as { id: string; done_at: string; items_done: string[]; difficulty: number | null; note: string | null }[],
});

/** Exercícios sugeridos pela análise concluída mais recente. */
export const useLatestExercises = () => useQuery({
  queryKey: ["latest-exercises"],
  queryFn: async () => {
    const { data, error } = await supabase.from("analysis_results").select("analysis_job_id, exercises").order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (error) throw error;
    const txt = (x: unknown) => (typeof x === "string" ? x : [(x as { title?: string })?.title, (x as { description?: string })?.description, (x as { text?: string })?.text].filter(Boolean).join(": "));
    return { job: (data?.analysis_job_id ?? null) as string | null, items: ((data?.exercises as unknown[]) ?? []).map(txt).filter(Boolean) };
  },
});
