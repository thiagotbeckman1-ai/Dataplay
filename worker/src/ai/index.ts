import type { Config } from "../config";
import { anthropicAnalyzer } from "./anthropic";
import type { Analyzer } from "./types";

export function createAnalyzer(cfg: Config): Analyzer {
  switch (cfg.ai.provider) {
    case "anthropic": return anthropicAnalyzer(cfg);
    default: throw new Error(`AI_PROVIDER "${cfg.ai.provider}" não suportado. Implemente um Analyzer em src/ai/.`);
  }
}
