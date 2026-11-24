// URL assinada e temporária para enviar a foto da raquete ao Storage (bucket privado).
import { BUCKET, admin, getUserId, json, preflight } from "../_shared/common.ts";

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
  const signed = await admin().storage.from(BUCKET()).createSignedUploadUrl(imageKey);
  if (signed.error) return json({ error: "internal" }, 500);
  const uploadUrl = signed.data.signedUrl;
  return json({ imageKey, uploadUrl });
});
