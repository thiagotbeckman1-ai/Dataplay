import { createWriteStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import { DeleteObjectCommand, GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import type { Config } from "./config";
import { PipelineError } from "./errors";

export function makeR2(cfg: Config) {
  const s3 = new S3Client({
    region: "auto", endpoint: `https://${cfg.r2.accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: cfg.r2.accessKeyId, secretAccessKey: cfg.r2.secretAccessKey },
  });
  return {
    async download(key: string, dest: string) {
      let res;
      try { res = await s3.send(new GetObjectCommand({ Bucket: cfg.r2.bucket, Key: key })); }
      catch { throw new PipelineError("download_failed", "Não foi possível baixar o vídeo", true); }
      if (!res.Body) throw new PipelineError("download_failed", "Vídeo vazio", true);
      if ((res.ContentLength ?? 0) > cfg.maxVideoBytes) throw new PipelineError("video_too_large", "Vídeo acima do limite do worker", false);
      await pipeline(res.Body as Readable, createWriteStream(dest)); // streaming: não carrega o vídeo na memória
    },
    async remove(key: string) { await s3.send(new DeleteObjectCommand({ Bucket: cfg.r2.bucket, Key: key })); },
  };
}
export type R2 = ReturnType<typeof makeR2>;
