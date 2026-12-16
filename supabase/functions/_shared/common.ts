import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  // O supabase-js do navegador manda também x-client-info (e às vezes x-supabase-api-version e x-region): sem eles na lista, o navegador barra a chamada.
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info, x-supabase-api-version, x-region",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

export const preflight = (req: Request) => (req.method === "OPTIONS" ? new Response("ok", { headers: cors }) : null);

export const admin = () =>
  createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

/** Valida o JWT do chamador e devolve o id do usuário (ou null). */
export async function getUserId(req: Request): Promise<string | null> {
  const token = req.headers.get("Authorization")?.replace("Bearer ", "");
  if (!token) return null;
  const { data, error } = await admin().auth.getUser(token);
  return error ? null : data.user?.id ?? null;
}

/** Bucket privado do Supabase Storage (criado na migration 0007). Sem policies: só o service role acessa. */
export const BUCKET = () => Deno.env.get("STORAGE_BUCKET") ?? "dataplay";
export const ALLOWED_MIME = ["video/mp4", "video/quicktime", "video/x-m4v"];

/** Segredo/variável sem espaços ou quebras de linha coladas junto (erro comum ao colar no painel). */
export const env = (k: string) => (Deno.env.get(k) ?? "").trim();
/** URL do site sem barra no final. */
export const siteUrl = () => env("SITE_URL").replace(/\/+$/, "");
