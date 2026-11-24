import { useEffect, useState } from "react";
import { Alert, ScrollView, Text, View, Pressable } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useProfile } from "@/lib/queries";
import { Button, Card, Field, H, P } from "@/lib/ui";
import { c, r } from "@/lib/theme";

const LEVELS = [["iniciante", "Iniciante"], ["intermediario", "Intermediário"], ["avancado", "Avançado"]] as const;
const HANDS = [["destro", "Destro"], ["canhoto", "Canhoto"]] as const;

function Choice<T extends string>({ label, options, value, onChange }: { label: string; options: readonly (readonly [T, string])[]; value: T | null; onChange: (v: T) => void }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: c.ink, fontWeight: "600", fontSize: 14 }}>{label}</Text>
      <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
        {options.map(([k, t]) => (
          <Pressable key={k} onPress={() => onChange(k)} accessibilityRole="radio" accessibilityState={{ selected: value === k }}
            style={{ paddingVertical: 10, paddingHorizontal: 14, borderRadius: r.sm, borderWidth: 1.5, borderColor: value === k ? c.brand : c.line, backgroundColor: value === k ? c.brand : c.surface }}>
            <Text style={{ color: value === k ? "#fff" : c.ink }}>{t}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export default function Profile() {
  const qc = useQueryClient();
  const { data } = useProfile();
  const [name, setName] = useState(""); const [level, setLevel] = useState<string | null>(null); const [hand, setHand] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (data) { setName(data.display_name ?? ""); setLevel(data.skill_level); setHand(data.dominant_hand); } }, [data]);

  const save = async () => {
    if (name.trim().length < 2) return Alert.alert("Nome muito curto", "Use pelo menos 2 caracteres.");
    setBusy(true);
    const { error } = await supabase.from("profiles").update({ display_name: name.trim(), skill_level: level, dominant_hand: hand, updated_at: new Date().toISOString() }).eq("id", data!.id);
    setBusy(false);
    if (error) return Alert.alert("Não foi possível salvar", error.message);
    qc.invalidateQueries({ queryKey: ["profile"] });
    Alert.alert("Perfil salvo");
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }} keyboardShouldPersistTaps="handled">
      <H>Seu perfil esportivo</H>
      <Card>
        <Field label="Nome ou apelido" value={name} onChangeText={setName} />
        <Choice label="Nível de jogo" options={LEVELS} value={level} onChange={setLevel} />
        <Choice label="Mão dominante" options={HANDS} value={hand} onChange={setHand} />
        <Button label="Salvar" onPress={save} loading={busy} disabled={!data} />
      </Card>
      <P muted>Essas informações ajudam a personalizar as análises. Todas são opcionais, exceto o nome.</P>
      <Button label="Sair da conta" variant="ghost" onPress={() => Alert.alert("Sair", "Deseja sair da sua conta?", [{ text: "Cancelar", style: "cancel" }, { text: "Sair", style: "destructive", onPress: () => supabase.auth.signOut() }])} />
    </ScrollView>
  );
}
