import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";
import { c, r } from "./theme";

export function Button({ label, onPress, loading, disabled, variant = "primary" }: {
  label: string; onPress: () => void; loading?: boolean; disabled?: boolean; variant?: "primary" | "ghost";
}) {
  const off = disabled || loading;
  const ghost = variant === "ghost";
  return (
    <Pressable
      accessibilityRole="button" accessibilityState={{ disabled: !!off }} onPress={onPress} disabled={off}
      style={({ pressed }) => [s.btn, ghost ? s.ghost : { backgroundColor: c.brand }, off && { opacity: 0.5 }, pressed && { opacity: 0.8 }]}
    >
      {loading ? <ActivityIndicator color={ghost ? c.brand : "#fff"} /> :
        <Text style={[s.btnTxt, ghost && { color: c.brand }]}>{label}</Text>}
    </Pressable>
  );
}

export function Field({ label, error, ...p }: TextInputProps & { label: string; error?: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput {...p} placeholderTextColor={c.muted} style={[s.input, error && { borderColor: c.danger }]} accessibilityLabel={label} />
      {error ? <Text style={s.err}>{error}</Text> : null}
    </View>
  );
}

export const Card = ({ children }: { children: React.ReactNode }) => <View style={s.card}>{children}</View>;
export const H = ({ children }: { children: string }) => <Text style={s.h}>{children}</Text>;
export const P = ({ children, muted }: { children: React.ReactNode; muted?: boolean }) =>
  <Text style={{ color: muted ? c.muted : c.ink, fontSize: 15, lineHeight: 22 }}>{children}</Text>;

export const STATUS_LABEL: Record<string, string> = {
  awaiting_upload: "Aguardando envio", queued: "Na fila", processing: "Processando",
  completed: "Concluída", failed: "Falhou", cancelled: "Cancelada",
};

const s = StyleSheet.create({
  btn: { minHeight: 48, borderRadius: r.md, alignItems: "center", justifyContent: "center", paddingHorizontal: 18 },
  ghost: { borderWidth: 1.5, borderColor: c.brand, backgroundColor: "transparent" },
  btnTxt: { color: "#fff", fontSize: 16, fontWeight: "600" },
  label: { color: c.ink, fontSize: 14, fontWeight: "600" },
  input: { minHeight: 48, borderWidth: 1.5, borderColor: c.line, borderRadius: r.sm, paddingHorizontal: 14, fontSize: 16, color: c.ink, backgroundColor: c.surface },
  err: { color: c.danger, fontSize: 13 },
  card: { backgroundColor: c.surface, borderRadius: r.lg, padding: 16, gap: 8, borderWidth: 1, borderColor: c.line },
  h: { color: c.ink, fontSize: 22, fontWeight: "700" },
});
