import { ScrollView, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { Card, H, P, STATUS_LABEL } from "@/lib/ui";
import { c } from "@/lib/theme";

const ACTIVE = ["awaiting_upload", "queued", "processing"];
const mmss = (n: number) => `${Math.floor(n / 60)}:${String(Math.round(n % 60)).padStart(2, "0")}`;
const text = (x: unknown): string => {
  if (typeof x === "string") return x;
  if (x && typeof x === "object") {
    const o = x as any;
    return [o.text ?? o.title, o.description, o.evidence_timestamps?.length ? `(${o.evidence_timestamps.map(mmss).join(", ")})` : "", o.confidence ? `· confiança ${o.confidence}` : ""].filter(Boolean).join(" ");
  }
  return String(x);
};

function List({ title, items }: { title: string; items: unknown }) {
  const arr = Array.isArray(items) ? items : [];
  if (!arr.length) return null;
  return <Card><H>{title}</H>{arr.map((it, i) => <P key={i}>• {text(it)}</P>)}</Card>;
}

export default function AnalysisDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const job = useQuery({
    queryKey: ["job", id],
    queryFn: async () => { const { data, error } = await supabase.from("analysis_jobs").select("*").eq("id", id).single(); if (error) throw error; return data; },
    refetchInterval: (q) => (q.state.data && ACTIVE.includes(q.state.data.status) ? 5000 : false),
  });
  const result = useQuery({
    queryKey: ["result", id], enabled: job.data?.status === "completed",
    queryFn: async () => { const { data, error } = await supabase.from("analysis_results").select("*").eq("analysis_job_id", id).maybeSingle(); if (error) throw error; return data; },
  });

  if (job.isLoading) return <View style={{ padding: 20 }}><P muted>Carregando…</P></View>;
  if (job.isError || !job.data) return <View style={{ padding: 20 }}><P>Não encontramos esta análise.</P></View>;
  const j = job.data; const rs = result.data;
  const metrics = Object.entries((rs?.metrics ?? {}) as Record<string, any>);

  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }}>
      <Card>
        <H>{j.title}</H>
        <Text style={{ color: j.status === "failed" ? c.danger : c.brand, fontWeight: "700" }}>{STATUS_LABEL[j.status] ?? j.status}</Text>
        {j.status === "queued" && <P muted>Seu vídeo foi recebido e aguarda processamento. Avisaremos quando o resultado estiver pronto.</P>}
        {j.status === "processing" && <P muted>Analisando… {j.progress}%</P>}
        {j.status === "failed" && <P>A análise falhou{j.error_message ? `: ${j.error_message}` : ""}. Se foi uma falha técnica, o crédito é devolvido.</P>}
        {j.status === "cancelled" && <P muted>Análise cancelada. O crédito foi devolvido.</P>}
      </Card>

      {rs && (
        <>
          {rs.summary ? <Card><H>Resumo</H><P>{rs.summary}</P></Card> : null}
          <List title="Pontos fortes" items={rs.strengths} />
          <List title="Oportunidades de evolução" items={rs.improvement_areas} />
          <List title="Técnica" items={rs.technical_findings} />
          <List title="Decisões táticas" items={rs.tactical_findings} />
          <List title="Exercícios recomendados" items={rs.exercises} />
          {metrics.length > 0 && (
            <Card>
              <H>Métricas</H>
              {metrics.map(([k, m]) => m?.status === "calculated"
                ? <P key={k}>{m.label ?? k}: {String(m.value)}{typeof m.confidence === "number" ? ` (confiança ${Math.round(m.confidence * 100)}%)` : ""}</P>
                : <P key={k} muted>{m?.label ?? k}: indisponível{m?.reason ? ` — ${m.reason}` : ""}</P>)}
            </Card>
          )}
          <List title="Limitações e confiança" items={rs.confidence_notes} />
        </>
      )}
    </ScrollView>
  );
}
