import { useRouter } from "expo-router";
import { useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/common/Button";
import { Card } from "@/components/common/Card";
import { Screen } from "@/components/common/Screen";
import { TextField } from "@/components/common/TextField";
import { createHunt } from "@/features/hunts/api";
import { colors, spacing, typography } from "@/theme";
import { getErrorMessage } from "@/utils/error";

export default function CreateHuntScreen() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [timerMinutes, setTimerMinutes] = useState("");
  const [loading, setLoading] = useState(false);

  const onCreate = async () => {
    if (!name.trim()) {
      Alert.alert("Missing game name", "Please enter a game name.");
      return;
    }
    if (name.trim().length > 12) {
      Alert.alert("Game name too long", "Game name must be 12 characters or fewer.");
      return;
    }

    const normalizedTimer = timerMinutes.trim();
    let timerLimitSeconds: number | null = null;
    if (normalizedTimer.length > 0) {
      const parsedMinutes = Number(normalizedTimer);
      if (!Number.isFinite(parsedMinutes) || parsedMinutes <= 0) {
        Alert.alert("Invalid timer", "Enter timer in minutes as a number greater than 0.");
        return;
      }
      timerLimitSeconds = Math.round(parsedMinutes * 60);
    }

    setLoading(true);
    try {
      const hunt = await createHunt({
        name: name.trim(),
        timerLimitSeconds,
      });

      router.push({
        pathname: "/host/targets" as never,
        params: {
          huntId: hunt.id,
          huntCode: hunt.code,
          huntName: hunt.name,
        } as never,
      });
    } catch (error) {
      Alert.alert("Unable to create game", getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen>
      <ScrollView keyboardDismissMode="interactive" keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <Text style={styles.title}>Create Game</Text>
      <Text style={styles.subtitle}>Describe your game's environment, and let players know how long the game runs.</Text>
      <View style={styles.cardsWrap}>
        <Card flat backgroundColor="#FFD11A">
          <View style={styles.cardInner}>
            <View>
              <Text style={styles.fieldLabel}>Game name</Text>
              <TextField
                label="Game Name"
                value={name}
                onChangeText={setName}
                placeholder="Living Room"
                maxLength={12}
              />
            </View>
            <View>
              <Text style={styles.fieldLabel}>Timer (minutes)</Text>
              <TextField
                label="Timer (minutes)"
                value={timerMinutes}
                onChangeText={setTimerMinutes}
                placeholder="30"
                keyboardType="decimal-pad"
              />
            </View>
            <View style={styles.buttonWrap}>
              <Button label="Add targets" tone="purple" onPress={onCreate} loading={loading} />
            </View>
          </View>
        </Card>
      </View>
      </ScrollView>
    </Screen>
  );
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
