import { useLocalSearchParams } from "expo-router";
import * as Clipboard from "expo-clipboard";
import { useEffect, useState } from "react";
import { Alert, Pressable, Share, StyleSheet, Text, TextInput, View } from "react-native";
import { Card } from "@/components/common/Card";
import { Screen } from "@/components/common/Screen";
import { listActivityEvents, subscribeActivityEvents } from "@/features/activity/api";
import { ActivityEvent } from "@/features/activity/types";
import { colors, spacing, typography } from "@/theme";
import { getErrorMessage } from "@/utils/error";

export default function HostLobbyScreen() {
  const params = useLocalSearchParams<{ huntId?: string; huntName?: string; huntCode?: string }>();
  const huntId = normalizeParam(params.huntId);
  const huntCode = normalizeParam(params.huntCode) || "N/A";
  const [activity, setActivity] = useState<ActivityEvent[]>([]);

  useEffect(() => {
    if (!huntId) return;
    void refreshActivity(huntId, setActivity);
    const unsubscribe = subscribeActivityEvents(huntId, () => {
      void refreshActivity(huntId, setActivity);
    });
    return () => {
      unsubscribe();
    };
  }, [huntId]);

  const onCopyCode = async () => {
    if (!huntCode || huntCode === "N/A") {
      Alert.alert("No join code", "Join code is not available yet.");
      return;
    }
    await Clipboard.setStringAsync(huntCode);
    Alert.alert("Copied", "Join code copied to clipboard.");
  };

  const onShareCode = async () => {
    if (!huntCode || huntCode === "N/A") {
      Alert.alert("No join code", "Join code is not available yet.");
      return;
    }
    const huntName = normalizeParam(params.huntName) || "Photo Hunt";
    const joinUrl = `goseekgo://player/join?code=${encodeURIComponent(huntCode)}`;
    await Share.share({
      title: "Join my Photo Hunt game",
      message: `Join my game "${huntName}" in Photo Hunt.\nTap to join: ${joinUrl}`,
      url: joinUrl,
    });
  };

  return (
    <Screen>
      <Text style={styles.title}>Game Details</Text>
      <Card>
        <Text style={styles.body}>Game: {params.huntName ?? "Unnamed Game"}</Text>
        <Text style={styles.label}>Join code</Text>
        <View style={styles.codeRow}>
          <TextInput value={huntCode} editable={false} selectTextOnFocus style={styles.codeField} />
        </View>
        <View style={styles.actionsRow}>
          <Pressable style={styles.actionButton} onPress={() => void onCopyCode()}>
            <Text style={styles.copyButtonText}>Copy</Text>
          </Pressable>
          <Pressable style={styles.actionButton} onPress={() => void onShareCode()}>
            <Text style={styles.copyButtonText}>Share</Text>
          </Pressable>
        </View>
        <Text style={styles.note}>Share this code with the other players in the game.</Text>
      </Card>

      <Text style={styles.activityTitle}>Live Activity</Text>
      {activity.length === 0 ? (
        <Card>
          <Text style={styles.body}>No activity yet.</Text>
        </Card>
      ) : null}
      {activity.map((event) => (
        <Card key={event.id}>
          <Text style={styles.activityText}>{event.event_text ?? event.event_type}</Text>
          <Text style={styles.activityMeta}>{new Date(event.created_at).toLocaleTimeString()}</Text>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: {
    alignSelf: "stretch",
    fontSize: typography.title,
    fontFamily: "OpenSans_700Bold",
    color: "#ffffff",
    backgroundColor: "#000000",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 0,
    marginHorizontal: -spacing.md,
    marginTop: -spacing.lg,
    marginBottom: spacing.md,
  },
  body: { color: colors.subtext, fontSize: typography.body, fontFamily: "OpenSans_400Regular" },
  label: { marginTop: spacing.sm, marginBottom: spacing.xs, color: colors.subtext, fontWeight: "600" },
  codeRow: { flexDirection: "row", alignItems: "center" },
  codeField: {
    flex: 1,
    backgroundColor: "#fafafa",
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    color: colors.text,
    fontWeight: "700",
  },
  actionsRow: { marginTop: spacing.sm, flexDirection: "row", gap: spacing.xs },
  actionButton: {
    flex: 1,
    backgroundColor: colors.text,
    borderRadius: 12,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    alignItems: "center",
  },
  copyButtonText: { color: "#ffffff", fontWeight: "700" },
  note: { color: colors.text, fontSize: typography.body, marginTop: spacing.sm, fontFamily: "OpenSans_400Regular" },
  activityTitle: {
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
    color: "#ffffff",
    fontSize: typography.subtitle,
    fontFamily: "OpenSans_700Bold",
  },
  activityText: { color: colors.text, fontSize: typography.body, fontWeight: "600" },
  activityMeta: { color: colors.subtext, marginTop: spacing.xs, fontSize: 12 },
});

function normalizeParam(value: string | string[] | undefined) {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

async function refreshActivity(huntId: string, setActivity: (events: ActivityEvent[]) => void) {
  try {
    const events = await listActivityEvents(huntId, 10);
    setActivity(events);
  } catch (error) {
    Alert.alert("Unable to load activity", getErrorMessage(error));
  }
}
