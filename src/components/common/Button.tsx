import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { colors, spacing } from "@/theme";

type ButtonProps = {
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  loading?: boolean;
  tone?: "black" | "purple";
  leftIcon?: React.ReactNode;
};

export function Button({ label, onPress, disabled = false, loading = false, tone = "black", leftIcon }: ButtonProps) {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.button,
        tone === "purple" ? styles.purple : styles.black,
        pressed ? styles.pressed : null,
      ]}
      onPress={onPress}
      disabled={disabled}
    >
      {loading ? (
        <ActivityIndicator color="#ffffff" />
      ) : (
        <View style={styles.content}>
          {leftIcon ? <View style={styles.iconWrap}>{leftIcon}</View> : null}
          <Text style={styles.label}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: spacing.md - 2,
    paddingHorizontal: spacing.md,
    minHeight: 48,
  },
  black: {
    backgroundColor: colors.primary,
  },
  purple: {
    backgroundColor: "#6d28d9",
  },
  label: {
    color: "#ffffff",
    fontWeight: "600",
    fontSize: 16,
  },
  content: {
    flexDirection: "row",
    alignItems: "center",
  },
  iconWrap: {
    marginRight: spacing.xs,
  },
  pressed: {
    opacity: 0.85,
  },
});
