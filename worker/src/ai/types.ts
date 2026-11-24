import type { Frame } from "../frames";

export type AnalysisContext = { skillLevel: string | null; dominantHand: string | null; durationSeconds: number };
export type RawAnalysis = { json: unknown; model: string; inputTokens?: number; outputTokens?: number };

/** Contrato único para qualquer provedor de IA com entrada de imagens. */
export interface Analyzer {
  analyze(frames: Frame[], ctx: AnalysisContext): Promise<RawAnalysis>;
}
