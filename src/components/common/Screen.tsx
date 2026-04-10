import { PropsWithChildren } from "react";
import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { spacing } from "@/theme";

type ScreenProps = PropsWithChildren<{
  gradientColors?: [string, string];
}>;

export function Screen({ children, gradientColors = ["#fb923c", "#6d28d9"] }: ScreenProps) {
  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <LinearGradient colors={gradientColors} style={styles.gradient}>
        <View style={styles.content}>{children}</View>
      </LinearGradient>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  gradient: {
    flex: 1,
  },
  content: {
    flex: 1,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.lg,
  },
});
