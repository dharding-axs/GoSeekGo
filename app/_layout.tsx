import { Stack } from "expo-router";
import { OpenSans_400Regular, OpenSans_700Bold } from "@expo-google-fonts/open-sans";
import { Nunito_800ExtraBold } from "@expo-google-fonts/nunito";
import { useFonts } from "expo-font";
import { StatusBar } from "expo-status-bar";
import "react-native-reanimated";
import { HeaderTitleTabs } from "@/components/common/HeaderTitleTabs";

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    OpenSans_400Regular,
    OpenSans_700Bold,
    Nunito_800ExtraBold,
  });

  if (!fontsLoaded) {
    return null;
  }

  return (
    <>
      <Stack
        screenOptions={{
          headerTitle: () => <HeaderTitleTabs />,
          headerBackVisible: false,
          headerBackButtonDisplayMode: "minimal",
          headerTintColor: "#ffffff",
          headerStyle: { backgroundColor: "#000000" },
        }}
      >
        <Stack.Screen name="index" options={{ title: "Photo Hunt" }} />
        <Stack.Screen name="host/create" options={{ title: "Create Game" }} />
        <Stack.Screen name="host/targets" options={{ title: "Add your targets" }} />
        <Stack.Screen name="host/lobby" options={{ title: "Photo Hunt Details" }} />
        <Stack.Screen name="player/join" options={{ title: "Join Game" }} />
        <Stack.Screen name="player/play" options={{ title: "Game" }} />
        <Stack.Screen name="player/leaderboard" options={{ title: "Leaderboard" }} />
      </Stack>
      <StatusBar style="light" />
    </>
  );
}
