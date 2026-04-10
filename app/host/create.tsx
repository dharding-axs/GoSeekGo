import { useRouter } from "expo-router";
import { useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/common/Button";
import { Card } from "@/components/common/Card";
import { Screen } from "@/components/common/Screen";
import { TextField } from "@/components/common/TextField";
import { createHunt } from "@/features/hunts/api";
import { spacing, typography } from "@/theme";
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
      <Text style={styles.title}>Create Game</Text>
      <Card>
        <TextField
          label="Game Name"
          value={name}
          onChangeText={setName}
          placeholder="Living Room"
          maxLength={12}
        />
        <TextField
          label="Timer (minutes, optional)"
          value={timerMinutes}
          onChangeText={setTimerMinutes}
          placeholder="30"
          keyboardType="decimal-pad"
        />
      </Card>
      <View style={styles.actions}>
        <Button label="Create Game" onPress={onCreate} loading={loading} />
      </View>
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
  actions: { marginTop: spacing.md },
});
