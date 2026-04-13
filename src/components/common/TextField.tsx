import { useContext, useLayoutEffect, useRef } from "react";
import { StyleSheet, Text, TextInput, TextInputProps, View } from "react-native";
import { CardLabelContext } from "@/components/common/Card";
import { colors, spacing } from "@/theme";

let _fieldCount = 0;

type TextFieldProps = TextInputProps & {
  label: string;
  rightAccessory?: React.ReactNode;
  borderColor?: string;
};

export function TextField({ label, rightAccessory, style, multiline, borderColor, ...props }: TextFieldProps) {
  const fieldId = useRef<string | null>(null);
  if (!fieldId.current) fieldId.current = `tf-${++_fieldCount}`;

  const registerLabel = useContext(CardLabelContext);

  useLayoutEffect(() => {
    if (!registerLabel) return;
    registerLabel(fieldId.current!, label);
  }, [label, registerLabel]);

  const labelParts = label.split(/(\([^)]*optional[^)]*\)|optional)/gi);

  return (
    <View style={styles.wrapper}>
      {!registerLabel && (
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
      )}
      <View style={[styles.inputRow, multiline ? styles.inputRowMultiline : null, borderColor ? { borderColor } : null]}>
        <TextInput
          style={[styles.input, multiline ? styles.inputMultiline : null, style]}
          placeholderTextColor="#c4b5fd"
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
    // No marginBottom — Card inner uses gap for spacing
  },
  label: {
    marginBottom: spacing.xs,
    color: "#000000",
    fontWeight: "600",
    fontSize: 20,
  },
  labelOptional: {
    color: "#c4b5fd",
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fafafa",
    borderColor: colors.primary,
    borderWidth: 2,
    borderRadius: 999,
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
