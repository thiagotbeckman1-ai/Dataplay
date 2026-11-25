import type { Config } from "../config";
import { PipelineError, httpError } from "../errors";
import { SYSTEM, userText } from "./prompt";
import type { Analyzer } from "./types";

function extractJson(text: string): unknown {
  const start = text.indexOf("{"); const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new PipelineError("ai_invalid_output", "A IA não devolveu JSON", true);
  try { return JSON.parse(text.slice(start, end + 1)); }
  catch { throw new PipelineError("ai_invalid_output", "JSON da IA malformado", true); }
}

export function anthropicAnalyzer(cfg: Config): Analyzer {
  return {
    async analyze(frames, ctx) {
      const content: unknown[] = [{ type: "text", text: userText(frames, ctx) }];
      for (const f of frames) {
        content.push({ type: "text", text: `Quadro ${f.index} (${f.timestamp}s):` });
        content.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: f.jpeg.toString("base64") } });
      }
      let res: Response;
      try {
        res = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: { "content-type": "application/json", "x-api-key": cfg.ai.apiKey, "anthropic-version": "2023-06-01" },
          body: JSON.stringify({ model: cfg.ai.model, max_tokens: cfg.ai.maxOutputTokens, system: SYSTEM, messages: [{ role: "user", content }] }),
          signal: AbortSignal.timeout(cfg.ai.timeoutMs),
        });
      } catch { throw new PipelineError("ai_unreachable", "Provedor de IA indisponível ou lento demais", true); }
      if (!res.ok) throw httpError(res.status, "ai");
      const body: any = await res.json();
      const text = (body.content ?? []).filter((b: any) => b.type === "text").map((b: any) => b.text).join("\n");
      if (body.stop_reason === "max_tokens") console.error("ia_truncada", { outputTokens: body.usage?.output_tokens, limite: cfg.ai.maxOutputTokens });
      return { json: extractJson(text), model: body.model ?? cfg.ai.model, inputTokens: body.usage?.input_tokens, outputTokens: body.usage?.output_tokens };
    },
  };
}
