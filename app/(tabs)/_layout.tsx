import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { c } from "@/lib/theme";

const icon = (name: keyof typeof Ionicons.glyphMap) => ({ color, size }: { color: string; size: number }) =>
  <Ionicons name={name} color={color} size={size} />;

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: c.brand, tabBarInactiveTintColor: c.muted, headerStyle: { backgroundColor: c.bg }, headerShadowVisible: false, headerTitleStyle: { color: c.ink } }}>
      <Tabs.Screen name="index" options={{ title: "Início", tabBarIcon: icon("home-outline") }} />
      <Tabs.Screen name="history" options={{ title: "Histórico", tabBarIcon: icon("time-outline") }} />
      <Tabs.Screen name="profile" options={{ title: "Perfil", tabBarIcon: icon("person-outline") }} />
    </Tabs>
  );
}
