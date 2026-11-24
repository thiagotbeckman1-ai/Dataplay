import { supabase } from "./supabase";

export type ApiError = "insufficient_credits" | "unsupported_format" | "video_too_large" | "video_too_long"
  | "upload_not_found" | "unauthorized" | "internal";

export const ERROR_TEXT: Record<string, string> = {
  insufficient_credits: "Você não tem créditos suficientes para esta análise.",
  unsupported_format: "Formato não aceito. Envie um vídeo MP4 ou MOV.",
  video_too_large: "O vídeo é maior que o limite do seu plano.",
  video_too_long: "O vídeo é mais longo que o limite do seu plano.",
  upload_not_found: "O envio não foi concluído. Tente novamente.",
  unauthorized: "Sua sessão expirou. Entre novamente.",
  internal: "Algo deu errado do nosso lado. Tente de novo em instantes.",
};

export async function callFunction<T>(name: string, body: unknown): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    const ctx = (error as any).context;
    const payload = ctx?.json ? await ctx.json().catch(() => null) : null;
    throw Object.assign(new Error(payload?.error ?? "internal"), { code: payload?.error ?? "internal", payload });
  }
  return data as T;
}
