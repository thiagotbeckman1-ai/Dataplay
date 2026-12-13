import { createWriteStream } from "node:fs";
import { readFile } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Config } from "./config";
import { PipelineError } from "./errors";

/** Supabase Storage (bucket privado). O worker usa o service role; baixa por URL assinada curta, em streaming. */
export function makeStorage(db: SupabaseClient, cfg: Config) {
  const bucket = db.storage.from(cfg.storageBucket);
  return {
    async download(key: string, dest: string) {
      const { data, error } = await bucket.createSignedUrl(key, 600);
      if (error || !data) throw new PipelineError("download_failed", "Não foi possível baixar o vídeo", true);
      let res: Response;
      try { res = await fetch(data.signedUrl); } catch { throw new PipelineError("download_failed", "Não foi possível baixar o vídeo", true); }
      if (!res.ok || !res.body) throw new PipelineError("download_failed", "Não foi possível baixar o vídeo", true);
      if (Number(res.headers.get("content-length") ?? 0) > cfg.maxVideoBytes) throw new PipelineError("video_too_large", "Vídeo acima do limite do worker", false);
      await pipeline(Readable.fromWeb(res.body as never), createWriteStream(dest)); // streaming: não carrega o vídeo na memória
    },
    async upload(key: string, file: string, contentType: string) {
      const { error } = await bucket.upload(key, await readFile(file), { contentType, upsert: true });
      if (error) throw new PipelineError("upload_failed", "Não foi possível guardar o vídeo gerado", true);
    },
    async remove(key: string) {
      const { error } = await bucket.remove([key]); // não falha se o objeto já não existe
      if (error) throw error;
    },
    /** Apaga todos os arquivos de uma pasta e das subpastas (um nível, ex.: pasta/<usuário>/arquivo). Devolve quantos apagou. */
    async removeFolder(prefix: string): Promise<number> {
      let n = 0;
      const { data: subs, error } = await bucket.list(prefix, { limit: 1000 });
      if (error) throw error;
      for (const s of subs ?? []) {
        const dir = `${prefix}/${s.name}`;
        if (s.id) { await bucket.remove([dir]); n++; continue; } // arquivo solto na pasta
        for (let round = 0; round < 50; round++) { // limite de segurança
          const { data: files, error: e2 } = await bucket.list(dir, { limit: 1000 });
          if (e2) throw e2;
          const keys = (files ?? []).filter((f) => f.id).map((f) => `${dir}/${f.name}`);
          if (!keys.length) break;
          const { error: e3 } = await bucket.remove(keys);
          if (e3) throw e3;
          n += keys.length;
        }
      }
      return n;
    },
  };
}
export type Storage = ReturnType<typeof makeStorage>;
