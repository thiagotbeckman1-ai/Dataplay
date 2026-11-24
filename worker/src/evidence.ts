/** Converte números de quadro em instantes do vídeo e descarta achados sem evidência válida. */
export function withTimestamps<T extends { evidence_frames: number[] }>(
  items: T[], frames: { index: number; timestamp: number }[],
): Array<Omit<T, "evidence_frames"> & { evidence_timestamps: number[] }> {
  const at = new Map(frames.map((f) => [f.index, f.timestamp]));
  return items.flatMap(({ evidence_frames, ...rest }) => {
    const ts = [...new Set(evidence_frames)].filter((i) => at.has(i)).map((i) => at.get(i)!).sort((a, b) => a - b);
    return ts.length ? [{ ...rest, evidence_timestamps: ts }] : [];
  });
}
