import { useLocalSearchParams } from "expo-router";
import * as Clipboard from "expo-clipboard";
import { useEffect, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { Alert, Pressable, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/common/Button";
import { Card } from "@/components/common/Card";
import { Screen } from "@/components/common/Screen";
import { TextField } from "@/components/common/TextField";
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
      <ScrollView showsVerticalScrollIndicator={false} style={styles.scroll}>
        <Text style={styles.title}>Game Details</Text>
        <Text style={styles.subtitle}>Share <Text style={styles.subtitleBold}>join code</Text> with the other players before the game begins.</Text>
        <View style={styles.contentWrap}>
          <Card flat backgroundColor="#FFD11A">
            <View style={styles.cardInner}>
              <View>
                <Text style={styles.fieldLabel}>Game</Text>
                <TextField
                  label="Game"
                  value={params.huntName ?? "Unnamed Game"}
                  editable={false}
                />
              </View>
              <View>
                <Text style={styles.fieldLabel}>Join code</Text>
                <TextField
                  label="Join code"
                  value={huntCode}
                  editable={false}
                  selectTextOnFocus
                  rightAccessory={
                    <Pressable style={styles.copyIconButton} onPress={() => void onCopyCode()} accessibilityRole="button" accessibilityLabel="Copy join code">
                      <Ionicons name="copy-outline" size={18} color="#ffffff" />
                    </Pressable>
                  }
                />
              </View>
              <View style={styles.buttonWrap}>
                <Button label="Share" tone="purple" onPress={() => void onShareCode()} />
              </View>
            </View>
          </Card>

          {activity.length > 0 && (
            <>
              <Text style={styles.activityTitle}>Live Activity</Text>
              {activity.map((event) => (
                <Card plain key={event.id}>
                  <View style={styles.activityCardInner}>
                    {event.players?.display_name ? (
                      <Text style={styles.activityPlayerName}>{event.players.display_name}</Text>
                    ) : null}
                    <Text style={styles.activityText}>{event.event_text ?? event.event_type}</Text>
                    <Text style={styles.activityMeta}>{new Date(event.created_at).toLocaleTimeString()}</Text>
                  </View>
                </Card>
              ))}
            </>
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { marginHorizontal: -spacing.md },
  contentWrap: { paddingHorizontal: spacing.md * 2, marginTop: spacing.sm * 2 },
  title: {
    fontSize: 30,
    fontFamily: "Nunito_800ExtraBold",
    color: "#000000",
    paddingTop: spacing.sm + spacing.sm / 2,
    paddingBottom: spacing.sm / 2,
    paddingHorizontal: spacing.md * 2,
  },
  subtitle: {
    paddingHorizontal: spacing.md * 2,
    fontSize: typography.body,
    color: colors.subtext,
    fontFamily: "OpenSans_400Regular",
  },
  subtitleBold: {
    fontFamily: "Nunito_800ExtraBold",
    color: colors.subtext,
  },
  cardInner: {
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    gap: spacing.md,
  },
  fieldLabel: {
    fontSize: 20,
    fontFamily: "Nunito_800ExtraBold",
    color: "#000000",
    marginBottom: spacing.xs,
  },
  copyIconButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#000000",
    alignItems: "center",
    justifyContent: "center",
  },
  buttonWrap: {
    marginTop: spacing.md,
    marginBottom: spacing.md,
    gap: spacing.md,
  },
  activityTitle: {
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
    fontSize: 20,
    fontFamily: "Nunito_800ExtraBold",
    color: "#000000",
  },
  activityCardInner: {
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
  },
  activityPlayerName: {
    color: "#000000",
    fontSize: typography.body,
    fontFamily: "Nunito_800ExtraBold",
    marginBottom: 2,
  },
  activityText: {
    color: colors.text,
    fontSize: typography.body,
    fontFamily: "OpenSans_400Regular",
    fontWeight: "600",
  },
  activityMeta: {
    color: colors.subtext,
    marginTop: spacing.xs,
    fontSize: typography.small,
    fontFamily: "OpenSans_400Regular",
  },
});

function normalizeParam(value: string | string[] | undefined) {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

async function refreshActivity(huntId: string, setActivity: (events: ActivityEvent[]) => void) {
  try {
    const events = await listActivityEvents(huntId, 20);
    setActivity(events);
  } catch (error) {
    Alert.alert("Unable to load activity", getErrorMessage(error));
  }
}
