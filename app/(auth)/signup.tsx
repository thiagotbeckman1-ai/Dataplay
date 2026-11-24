import { useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { Link } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { supabase } from "@/lib/supabase";
import { Button, Field, H, P } from "@/lib/ui";
import { c } from "@/lib/theme";

const schema = z.object({
  name: z.string().trim().min(2, "Informe seu nome ou apelido").max(40),
  email: z.string().trim().email("Informe um e-mail válido"),
  password: z.string().min(8, "Use pelo menos 8 caracteres"),
});
type Form = z.infer<typeof schema>;

export default function Signup() {
  const [busy, setBusy] = useState(false);
  const { control, handleSubmit, formState: { errors } } = useForm<Form>({ resolver: zodResolver(schema), defaultValues: { name: "", email: "", password: "" } });

  const onSubmit = async (v: Form) => {
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({ email: v.email, password: v.password, options: { data: { display_name: v.name } } });
    setBusy(false);
    if (error) return Alert.alert("Não foi possível criar a conta", error.message);
    if (!data.session) Alert.alert("Confirme seu e-mail", "Enviamos um link de confirmação. Depois de confirmar, volte e entre.");
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 24, gap: 16, flexGrow: 1, justifyContent: "center" }} keyboardShouldPersistTaps="handled">
          <H>Criar conta</H>
          <P muted>Você começa com créditos gratuitos para sua primeira análise.</P>
          <Controller control={control} name="name" render={({ field }) => <Field label="Nome ou apelido" value={field.value} onChangeText={field.onChange} error={errors.name?.message} />} />
          <Controller control={control} name="email" render={({ field }) => <Field label="E-mail" value={field.value} onChangeText={field.onChange} autoCapitalize="none" keyboardType="email-address" error={errors.email?.message} />} />
          <Controller control={control} name="password" render={({ field }) => <Field label="Senha" value={field.value} onChangeText={field.onChange} secureTextEntry autoComplete="new-password" error={errors.password?.message} />} />
          <Button label="Criar conta" onPress={handleSubmit(onSubmit)} loading={busy} />
          <View><Link href="/(auth)/login" style={{ color: c.brand, textAlign: "center", fontSize: 15, paddingVertical: 8 }}>Já tenho conta</Link></View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
