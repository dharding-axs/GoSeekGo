import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/common/Button";
import { Card } from "@/components/common/Card";
import { Screen } from "@/components/common/Screen";
import { TextField } from "@/components/common/TextField";
import { joinHunt } from "@/features/players/api";
import { spacing, typography } from "@/theme";
import { getErrorMessage } from "@/utils/error";

export default function JoinHuntScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ code?: string | string[] }>();
  const [code, setCode] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const incomingCode = normalizeParam(params.code).trim();
    if (incomingCode) {
      setCode(incomingCode.toUpperCase());
    }
  }, [params.code]);

  const onJoin = async () => {
    if (!code.trim() || !displayName.trim()) {
      Alert.alert("Missing info", "Enter join code and display name.");
      return;
    }

    setLoading(true);
    try {
      const result = await joinHunt({
        code: code.trim(),
        displayName: displayName.trim(),
      });
      router.push({
        pathname: "/player/play" as never,
        params: {
          huntId: result.hunt.id,
          huntName: result.hunt.name,
          huntCreatedAt: result.hunt.created_at,
          timerLimitSeconds: result.hunt.timer_limit_seconds != null ? String(result.hunt.timer_limit_seconds) : "",
          playerId: result.player.id,
          displayName: result.player.display_name,
        } as never,
      });
    } catch (error) {
      Alert.alert("Unable to join game", getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen>
      <Text style={styles.title}>Join Game</Text>
      <Card>
        <TextField
          label="Join Code"
          value={code}
          onChangeText={setCode}
          placeholder="PARTY1"
          autoCapitalize="characters"
        />
        <TextField
          label="Player name"
          value={displayName}
          onChangeText={setDisplayName}
          placeholder="Alex"
        />
      </Card>
      <View style={styles.actions}>
        <Button label="Join Game" onPress={onJoin} loading={loading} />
      </View>
    </Screen>
  );
}

function normalizeParam(value: string | string[] | undefined) {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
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
  actions: { marginTop: spacing.md },
});
