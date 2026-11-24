import { useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { Link } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { supabase } from "@/lib/supabase";
import { Button, Field, H, P } from "@/lib/ui";
import { c } from "@/lib/theme";

const schema = z.object({
  email: z.string().trim().email("Informe um e-mail válido"),
  password: z.string().min(1, "Informe a senha"),
});
type Form = z.infer<typeof schema>;

export default function Login() {
  const [busy, setBusy] = useState(false);
  const { control, handleSubmit, getValues, formState: { errors } } = useForm<Form>({ resolver: zodResolver(schema), defaultValues: { email: "", password: "" } });

  const onSubmit = async (v: Form) => {
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword(v);
    setBusy(false);
    if (error) Alert.alert("Não foi possível entrar", error.message === "Invalid login credentials" ? "E-mail ou senha incorretos." : error.message);
  };

  const reset = async () => {
    const email = getValues("email").trim();
    if (!z.string().email().safeParse(email).success) return Alert.alert("Recuperar senha", "Digite seu e-mail no campo acima primeiro.");
    const { error } = await supabase.auth.resetPasswordForEmail(email);
    Alert.alert(error ? "Não foi possível enviar" : "Verifique seu e-mail", error ? error.message : "Se o e-mail estiver cadastrado, você receberá o link para criar uma nova senha.");
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 24, gap: 16, flexGrow: 1, justifyContent: "center" }} keyboardShouldPersistTaps="handled">
          <View style={{ gap: 4, marginBottom: 8 }}>
            <Text style={{ fontSize: 34, fontWeight: "800", color: c.brand }}>DataPlay</Text>
            <P muted>Seu treinador de beach tennis, a partir dos seus vídeos.</P>
          </View>
          <H>Entrar</H>
          <Controller control={control} name="email" render={({ field }) => (
            <Field label="E-mail" value={field.value} onChangeText={field.onChange} autoCapitalize="none" keyboardType="email-address" autoComplete="email" error={errors.email?.message} />
          )} />
          <Controller control={control} name="password" render={({ field }) => (
            <Field label="Senha" value={field.value} onChangeText={field.onChange} secureTextEntry autoComplete="current-password" error={errors.password?.message} />
          )} />
          <Button label="Entrar" onPress={handleSubmit(onSubmit)} loading={busy} />
          <Button label="Esqueci minha senha" variant="ghost" onPress={reset} />
          <Link href="/(auth)/signup" style={{ color: c.brand, textAlign: "center", fontSize: 15, paddingVertical: 8 }}>Ainda não tenho conta</Link>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
