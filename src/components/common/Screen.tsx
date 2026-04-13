import { PropsWithChildren } from "react";
import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, spacing } from "@/theme";

type ScreenProps = PropsWithChildren<{
  gradientColors?: [string, string];
}>;

export function Screen({ children, gradientColors }: ScreenProps) {
  return (
    <SafeAreaView style={styles.container} edges={[]}>
      {gradientColors ? (
        <LinearGradient colors={gradientColors} style={styles.fill}>
          <View style={styles.content}>{children}</View>
        </LinearGradient>
      ) : (
        <View style={[styles.fill, styles.solid]}>
          <View style={styles.content}>{children}</View>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  fill: {
    flex: 1,
  },
  solid: {
    backgroundColor: colors.background,
  },
  content: {
    flex: 1,
    paddingHorizontal: spacing.md,
  },
});
