import { FlatList, RefreshControl, Text } from "react-native";
import { useRouter } from "expo-router";
import { Card, P, STATUS_LABEL } from "@/lib/ui";
import { useJobs } from "@/lib/queries";
import { c } from "@/lib/theme";

export default function History() {
  const router = useRouter();
  const jobs = useJobs();
  return (
    <FlatList
      data={jobs.data ?? []} keyExtractor={(j) => j.id}
      contentContainerStyle={{ padding: 20, gap: 12 }}
      refreshControl={<RefreshControl refreshing={jobs.isRefetching} onRefresh={() => jobs.refetch()} />}
      ListEmptyComponent={jobs.isLoading ? <P muted>Carregando…</P> : jobs.isError ? <P>Não foi possível carregar o histórico. Puxe para tentar de novo.</P> : <P muted>Nenhuma análise ainda. Quando você enviar um vídeo, ele aparece aqui com o status.</P>}
      renderItem={({ item: j }) => (
        <Card>
          <Text onPress={() => router.push({ pathname: "/analysis/[id]", params: { id: j.id } })} style={{ color: c.ink, fontSize: 16, fontWeight: "600" }} accessibilityRole="link">{j.title}</Text>
          <P muted>{STATUS_LABEL[j.status] ?? j.status} · {new Date(j.created_at).toLocaleDateString("pt-BR")}</P>
        </Card>
      )}
    />
  );
}
