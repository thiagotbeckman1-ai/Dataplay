import { useQuery } from "@tanstack/react-query";
import { supabase } from "./supabase";

export const useProfile = () => useQuery({
  queryKey: ["profile"],
  queryFn: async () => {
    const { data, error } = await supabase.from("profiles").select("*").single();
    if (error) throw error; return data;
  },
});

export const useCredits = () => useQuery({
  queryKey: ["credits"],
  queryFn: async () => {
    const { data, error } = await supabase.from("credit_accounts").select("available_credits, reserved_credits").single();
    if (error) throw error; return data;
  },
});

export const usePlan = () => useQuery({
  queryKey: ["plan"],
  queryFn: async () => {
    const { data: sub } = await supabase.from("subscriptions").select("plan_code, expires_at").eq("status", "active")
      .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`).order("created_at", { ascending: false }).limit(1).maybeSingle();
    const { data: plan, error } = await supabase.from("plans").select("*").eq("code", sub?.plan_code ?? "free").single();
    if (error) throw error; return plan;
  },
});

export const useJobs = (limit?: number) => useQuery({
  queryKey: ["jobs", limit ?? "all"],
  queryFn: async () => {
    let q = supabase.from("analysis_jobs").select("id, title, status, progress, analysis_type, created_at, error_message").order("created_at", { ascending: false });
    if (limit) q = q.limit(limit);
    const { data, error } = await q; if (error) throw error; return data;
  },
});

export const useAnalysisCost = (type: string) => useQuery({
  queryKey: ["cost", type],
  queryFn: async () => {
    const { data, error } = await supabase.from("analysis_costs").select("credits").eq("analysis_type", type).single();
    if (error) throw error; return data.credits as number;
  },
});
