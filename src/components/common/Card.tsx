import React, { createContext, PropsWithChildren, useCallback, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors, spacing } from "@/theme";

export type LabelRegistrar = (id: string, label: string) => void;
export const CardLabelContext = createContext<LabelRegistrar | null>(null);

function CardFieldLabel({ label }: { label: string }) {
  const clean = label.replace(/\s*\([^)]*\)/g, "").trim();
  return <Text style={labelStyles.text}>{clean}</Text>;
}

const labelStyles = StyleSheet.create({
  text: { color: "#000000", fontWeight: "600", fontSize: 20, marginBottom: spacing.xs },
  optional: { color: "#c4b5fd" },
});

export function Card({ children, footer, flat, plain, title, backgroundColor }: PropsWithChildren<{ footer?: React.ReactNode; flat?: boolean; plain?: boolean; title?: string; backgroundColor?: string }>) {
  const labelsRef = useRef<{ id: string; label: string }[]>([]);
  const [, bump] = useState(0);

  const registerLabel = useCallback((id: string, label: string) => {
    const idx = labelsRef.current.findIndex(e => e.id === id);
    if (idx >= 0 && labelsRef.current[idx].label === label) return;
    if (idx >= 0) {
      labelsRef.current = labelsRef.current.map((e, i) => (i === idx ? { id, label } : e));
    } else {
      labelsRef.current = [...labelsRef.current, { id, label }];
    }
    bump(n => n + 1);
  }, []);

  return (
    <CardLabelContext.Provider value={registerLabel}>
      <View style={[styles.card, flat ? styles.cardFlat : null, backgroundColor ? { backgroundColor } : null]}>
        {!flat && title && (
          <View style={styles.labelArea}>
            <CardFieldLabel label={title} />
          </View>
        )}
        {!flat && !title && labelsRef.current.length > 0 && (
          <View style={styles.labelArea}>
            {labelsRef.current.map(({ id, label }) => (
              <CardFieldLabel key={id} label={label} />
            ))}
          </View>
        )}
        {flat || plain ? children : <View style={styles.inner}>{children}</View>}
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </View>
    </CardLabelContext.Provider>
  );
}

const styles = StyleSheet.create({
  cardFlat: {
    backgroundColor: "#FFE033",
  },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 24,
    padding: spacing.md,
    marginBottom: spacing.sm,
    shadowColor: colors.shadow,
    shadowOpacity: 0.06,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  labelArea: {
    marginBottom: spacing.sm,
  },
  footer: {
    paddingTop: spacing.md,
    paddingBottom: spacing.xs,
  },
  inner: {
    backgroundColor: "#FFE033",
    borderRadius: 16,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
});
