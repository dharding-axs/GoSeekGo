import { StyleSheet, Text, TextInput, TextInputProps, View } from "react-native";
import { colors, spacing } from "@/theme";

type TextFieldProps = TextInputProps & {
  label: string;
  rightAccessory?: React.ReactNode;
};

export function TextField({ label, rightAccessory, style, multiline, ...props }: TextFieldProps) {
  const labelParts = label.split(/(\([^)]*optional[^)]*\)|optional)/gi);

  return (
    <View style={styles.wrapper}>
      <Text style={styles.label}>
        {labelParts.map((part, index) => {
          const normalized = part.toLowerCase();
          const isOptionalToken = normalized === "optional" || /\([^)]*optional[^)]*\)/.test(normalized);
          return (
            <Text key={`${part}-${index}`} style={isOptionalToken ? styles.labelOptional : null}>
              {part}
            </Text>
          );
        })}
      </Text>
      <View style={[styles.inputRow, multiline ? styles.inputRowMultiline : null]}>
        <TextInput
          style={[styles.input, multiline ? styles.inputMultiline : null, style]}
          placeholderTextColor="#94a3b8"
          multiline={multiline}
          {...props}
        />
        {rightAccessory ? <View style={styles.accessory}>{rightAccessory}</View> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: spacing.md,
  },
  label: {
    marginBottom: spacing.xs,
    color: colors.subtext,
    fontWeight: "600",
  },
  labelOptional: {
    color: "#94a3b8",
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fafafa",
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: spacing.sm,
  },
  inputRowMultiline: {
    alignItems: "flex-start",
    paddingTop: spacing.sm,
  },
  input: {
    flex: 1,
    paddingVertical: spacing.sm,
    color: colors.text,
  },
  inputMultiline: {
    minHeight: 84,
    textAlignVertical: "top",
  },
  accessory: {
    marginLeft: spacing.xs,
    alignSelf: "center",
  },
});
