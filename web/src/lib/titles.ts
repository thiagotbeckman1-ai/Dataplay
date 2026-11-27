/** Próximo nome padrão: "Análise N", continuando depois do maior número já usado (apagar uma análise não repete números). */
export function nextAnalysisTitle(titles: string[]): string {
  const nums = titles.map((t) => /^Análise (\d+)$/.exec(t)?.[1]).filter(Boolean).map(Number);
  return `Análise ${(nums.length ? Math.max(...nums) : titles.length) + 1}`;
}
