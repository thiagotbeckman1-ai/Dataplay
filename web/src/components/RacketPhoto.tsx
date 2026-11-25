import { useQuery } from "@tanstack/react-query";
import { callFunction } from "../lib/api";

/** Foto da raquete (bucket privado: busca uma URL assinada curta). */
export function RacketPhoto({ id, hasImage, size = 96 }: { id: string; hasImage: boolean; size?: number }) {
  const q = useQuery({
    queryKey: ["racket-photo", id], enabled: hasImage, staleTime: 30 * 60_000, retry: 0,
    queryFn: async () => (await callFunction<{ url: string }>("media-url", { kind: "racket", id })).url,
  });
  const box = { width: size, height: size, borderRadius: 12, background: "#ffffff12", flex: "none" as const, objectFit: "cover" as const };
  return q.data ? <img src={q.data} alt="Foto da raquete" style={box} loading="lazy" /> : <div style={box} aria-hidden />;
}
