import { createClient } from "npm:@supabase/supabase-js@2";
import { S3Client } from "npm:@aws-sdk/client-s3@3";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey",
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

export const r2 = () =>
  new S3Client({
    region: "auto",
    endpoint: `https://${Deno.env.get("CLOUDFLARE_ACCOUNT_ID")}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: Deno.env.get("CLOUDFLARE_R2_ACCESS_KEY_ID")!,
      secretAccessKey: Deno.env.get("CLOUDFLARE_R2_SECRET_ACCESS_KEY")!,
    },
  });

export const BUCKET = () => Deno.env.get("CLOUDFLARE_R2_BUCKET")!;
export const ALLOWED_MIME = ["video/mp4", "video/quicktime", "video/x-m4v"];
