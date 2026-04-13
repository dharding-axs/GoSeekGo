import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { colors, spacing } from "@/theme";

type ButtonProps = {
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  loading?: boolean;
  tone?: "black" | "purple" | "darkPurple" | "secondary" | "pink";
  leftIcon?: React.ReactNode;
};

export function Button({ label, onPress, disabled = false, loading = false, tone = "black", leftIcon }: ButtonProps) {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.button,
        tone === "secondary" ? styles.secondary : tone === "darkPurple" ? styles.darkPurple : tone === "purple" ? styles.purpleStyle : tone === "pink" ? styles.pink : styles.primary,
        pressed ? styles.pressed : null,
        disabled ? styles.disabled : null,
      ]}
      onPress={onPress}
      disabled={disabled}
    >
      {loading ? (
        <ActivityIndicator color={tone === "secondary" ? colors.text : "#ffffff"} />
      ) : (
        <View style={styles.content}>
          {leftIcon ? <View style={styles.iconWrap}>{leftIcon}</View> : null}
          <Text style={[styles.label, tone === "secondary" ? styles.labelSecondary : styles.labelPrimary]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    minHeight: 52,
  },
  primary: {
    backgroundColor: "#000000",
  },
  purpleStyle: {
    backgroundColor: colors.primary,
  },
  darkPurple: {
    backgroundColor: "#4C1D95",
  },
  pink: {
    backgroundColor: "#EC4899",
  },
  secondary: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  label: {
    fontWeight: "700",
    fontSize: 16,
  },
  labelPrimary: {
    color: "#ffffff",
  },
  labelSecondary: {
    color: colors.text,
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
  disabled: {
    opacity: 0.5,
  },
});
