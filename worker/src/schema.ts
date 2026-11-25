import { z } from "zod";

export const SKILLS = ["saque", "devolucao", "voleio", "smash", "defesa", "posicionamento", "deslocamento", "outros"] as const;

const Finding = z.object({
  text: z.string().min(3).max(600),
  evidence_frames: z.array(z.number().int()).max(12).default([]),
  confidence: z.enum(["alta", "media", "baixa"]),
  skill: z.enum(SKILLS).catch("outros"), // habilidade/técnica a que o achado se refere (alimenta o gráfico-resumo)
});
const Exercise = z.object({ title: z.string().min(2).max(120), description: z.string().min(3).max(600) });

export const AnalysisSchema = z.object({
  summary: z.string().min(10).max(1500),
  strengths: z.array(Finding).max(8),
  improvement_areas: z.array(Finding).max(8),
  technical_findings: z.array(Finding).max(8),
  tactical_findings: z.array(Finding).max(8),
  exercises: z.array(Exercise).max(8),
  confidence_notes: z.array(z.string().max(400)).max(10),
});
