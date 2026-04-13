import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/common/Button";
import { Card } from "@/components/common/Card";
import { Screen } from "@/components/common/Screen";
import { TextField } from "@/components/common/TextField";
import { joinHunt } from "@/features/players/api";
import { colors, spacing, typography } from "@/theme";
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
      <ScrollView keyboardDismissMode="interactive" keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <Text style={styles.title}>Join Game</Text>
      <Text style={styles.subtitle}>Add your name for other players to see.</Text>
      <View style={styles.cardsWrap}>
        <Card flat backgroundColor="#22D3EE">
          <View style={styles.cardInner}>
            <View>
              <Text style={styles.fieldLabel}>Join code</Text>
              <TextField
                borderColor="#EC4899"
                placeholderTextColor="#F9A8D4"
                label="Join Code"
                value={code}
                onChangeText={setCode}
                placeholder="PARTY1"
                autoCapitalize="characters"
              />
            </View>
            <View>
              <Text style={styles.fieldLabel}>Player name</Text>
              <TextField
                borderColor="#EC4899"
                placeholderTextColor="#F9A8D4"
                label="Player name"
                value={displayName}
                onChangeText={setDisplayName}
                placeholder="Alex"
              />
            </View>
            <View style={styles.buttonWrap}>
              <Button label="Join game" tone="pink" onPress={onJoin} loading={loading} />
            </View>
          </View>
        </Card>
      </View>
      </ScrollView>
    </Screen>
  );
}

function normalizeParam(value: string | string[] | undefined) {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

const styles = StyleSheet.create({
  title: {
    fontSize: 30,
    fontFamily: "Nunito_800ExtraBold",
    color: "#000000",
    paddingTop: spacing.sm + spacing.sm / 2,
    paddingBottom: spacing.sm / 2,
    paddingHorizontal: spacing.md,
  },
  subtitle: {
    paddingHorizontal: spacing.md,
    fontSize: typography.body,
    color: colors.subtext,
    fontFamily: "OpenSans_400Regular",
  },
  cardsWrap: {
    paddingHorizontal: spacing.md,
    marginTop: spacing.sm * 2,
  },
  cardInner: {
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    gap: spacing.md,
  },
  buttonWrap: {
    marginTop: spacing.md,
  },
  fieldLabel: {
    fontSize: 20,
    fontFamily: "Nunito_800ExtraBold",
    color: "#000000",
    marginBottom: spacing.xs,
  },
});
