// URL assinada e temporária para enviar a foto da raquete ao R2 (bucket privado).
import { PutObjectCommand } from "npm:@aws-sdk/client-s3@3";
import { getSignedUrl } from "npm:@aws-sdk/s3-request-presigner@3";
import { BUCKET, getUserId, json, preflight, r2 } from "../_shared/common.ts";

const IMAGES = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 8 * 1024 * 1024;

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const userId = await getUserId(req);
  if (!userId) return json({ error: "unauthorized" }, 401);
  const { mimeType, sizeBytes } = await req.json().catch(() => ({}));
  if (!IMAGES.includes(mimeType)) return json({ error: "unsupported_image" }, 422);
  if (!(sizeBytes > 0) || sizeBytes > MAX_BYTES) return json({ error: "image_too_large" }, 422);

  const imageKey = `racket-images/${userId}/${crypto.randomUUID()}`;
  const uploadUrl = await getSignedUrl(r2(), new PutObjectCommand({ Bucket: BUCKET(), Key: imageKey, ContentType: mimeType }), { expiresIn: 600 });
  return json({ imageKey, uploadUrl });
});
