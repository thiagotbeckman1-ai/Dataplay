import { RefreshControl, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { Button, Card, H, P, STATUS_LABEL } from "@/lib/ui";
import { useCredits, useJobs, usePlan, useProfile } from "@/lib/queries";
import { c } from "@/lib/theme";

export default function Home() {
  const router = useRouter();
  const qc = useQueryClient();
  const profile = useProfile(); const credits = useCredits(); const plan = usePlan(); const jobs = useJobs(3);
  const refreshing = profile.isRefetching || jobs.isRefetching;
  const hasError = profile.isError || credits.isError || jobs.isError;

  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => qc.invalidateQueries()} />}>
      <View><H>{profile.data?.display_name ? `Olá, ${profile.data.display_name}` : "Olá"}</H><P muted>Plano {plan.data?.name ?? "…"}</P></View>

      {hasError && <Card><P>Não conseguimos carregar seus dados. Puxe a tela para baixo para tentar de novo.</P></Card>}

      <Card>
        <Text style={{ color: c.muted, fontSize: 14 }}>Créditos disponíveis</Text>
        <Text style={{ color: c.ball, fontSize: 44, fontWeight: "800" }}>{credits.data?.available_credits ?? "–"}</Text>
        {!!credits.data?.reserved_credits && <P muted>{credits.data.reserved_credits} reservado(s) em análises em andamento</P>}
      </Card>

      <Button label="Nova análise" onPress={() => router.push("/analysis/new")} />

      <H>Últimas análises</H>
      {jobs.data?.length === 0 && (
        <Card><P>Você ainda não enviou nenhum vídeo. Grave um treino ou uma partida e toque em Nova análise.</P></Card>
      )}
      {jobs.data?.map((j) => (
        <Card key={j.id}>
          <Text onPress={() => router.push({ pathname: "/analysis/[id]", params: { id: j.id } })} style={{ color: c.ink, fontSize: 16, fontWeight: "600" }} accessibilityRole="link">{j.title}</Text>
          <P muted>{STATUS_LABEL[j.status] ?? j.status} · {new Date(j.created_at).toLocaleDateString("pt-BR")}</P>
        </Card>
      ))}
    </ScrollView>
  );
}
