import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Alert } from "react-native";
import { ScrollView, StyleSheet, Text } from "react-native";
import { Card } from "@/components/common/Card";
import { Screen } from "@/components/common/Screen";
import { listActivityEvents, subscribeActivityEvents } from "@/features/activity/api";
import { ActivityEvent } from "@/features/activity/types";
import { getLeaderboard, subscribeLeaderboard } from "@/features/leaderboard/api";
import { LeaderboardEntry } from "@/features/leaderboard/types";
import { colors, spacing, typography } from "@/theme";
import { getErrorMessage } from "@/utils/error";

export default function LeaderboardScreen() {
  const params = useLocalSearchParams<{ huntId?: string; huntName?: string }>();
  const huntId = normalizeParam(params.huntId);
  const huntName = normalizeParam(params.huntName);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [activity, setActivity] = useState<ActivityEvent[]>([]);

  useEffect(() => {
    if (!huntId) return;
    void refresh();

    const unsubScores = subscribeLeaderboard(huntId, () => {
      void refreshLeaderboard();
    });
    const unsubActivity = subscribeActivityEvents(huntId, () => {
      void refreshActivity();
    });

    return () => {
      unsubScores();
      unsubActivity();
    };
  }, [huntId]);

  const refreshLeaderboard = async () => {
    try {
      const rows = await getLeaderboard(huntId);
      setEntries(rows);
    } catch (error) {
      Alert.alert("Unable to load leaderboard", getErrorMessage(error));
    }
  };

  const refreshActivity = async () => {
    try {
      const rows = await listActivityEvents(huntId, 6);
      setActivity(rows);
    } catch {
      // Keep screen usable even if activity feed fails.
    }
  };

  const refresh = async () => {
    await Promise.all([refreshLeaderboard(), refreshActivity()]);
  };

  return (
    <Screen>
      <ScrollView>
        <Text style={styles.title}>Leaderboard</Text>
        <Text style={styles.subTitle}>{huntName || "Current Game"}</Text>
        {!huntId ? (
          <Card>
            <Text style={styles.body}>Missing game context. Rejoin the game to view the leaderboard.</Text>
          </Card>
        ) : null}

        {huntId && entries.length === 0 ? (
          <Card>
            <Text style={styles.body}>No score entries yet. First find wins bragging rights!</Text>
          </Card>
        ) : null}
        {entries.length > 0 ? (
          entries.map((entry, index) => (
            <Card key={entry.player_id}>
              <Text style={styles.rowTitle}>
                #{index + 1} {entry.display_name}
              </Text>
              <Text style={styles.body}>{entry.items_found_count} targets found</Text>
            </Card>
          ))
        ) : null}

        <Text style={styles.activityTitle}>Activity Feed</Text>
        {activity.map((event) => (
          <Card key={event.id}>
            <Text style={styles.rowTitle}>{event.event_text ?? event.event_type}</Text>
            <Text style={styles.activityMeta}>{formatTime(event.created_at)}</Text>
          </Card>
        ))}
      </ScrollView>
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
  subTitle: { marginBottom: spacing.md, color: colors.subtext, fontSize: typography.body, fontFamily: "OpenSans_400Regular" },
  rowTitle: { color: colors.text, fontSize: typography.body, fontWeight: "700" },
  body: { color: colors.subtext, fontSize: typography.body, fontFamily: "OpenSans_400Regular" },
  activityTitle: {
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
    color: "#ffffff",
    fontSize: typography.subtitle,
    fontFamily: "OpenSans_700Bold",
  },
  activityMeta: { color: colors.subtext, fontSize: 12, marginTop: spacing.xs },
});

function normalizeParam(value: string | string[] | undefined) {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

function formatTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "--";
  return date.toLocaleTimeString();
}
