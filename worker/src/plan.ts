/** Instantes (em segundos) dos quadros a extrair: espaçados de forma uniforme, no meio de cada trecho. */
export function planFrameTimestamps(durationSeconds: number, maxFrames: number, minSecondsPerFrame = 2): number[] {
  if (!Number.isFinite(durationSeconds) || durationSeconds < 3 || maxFrames < 1) return [];
  const n = Math.max(1, Math.min(Math.floor(maxFrames), Math.floor(durationSeconds / minSecondsPerFrame)));
  return Array.from({ length: n }, (_, i) => Math.round(((durationSeconds * (i + 0.5)) / n) * 10) / 10);
}
