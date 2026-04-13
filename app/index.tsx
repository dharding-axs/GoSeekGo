import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/common/Button";
import { Card } from "@/components/common/Card";
import { Screen } from "@/components/common/Screen";
import { colors, spacing, typography } from "@/theme";

export default function HomeScreen() {
  const router = useRouter();

  return (
    <Screen>
      <View style={styles.header}>
        <View style={styles.titleBar}>
          <Text style={styles.title}>GoSeekGo</Text>
          <Text style={styles.subtitle}>A photo based scavenger hunt for friends.</Text>
        </View>
      </View>

      <View style={styles.howToPlayHeadingRow}>
        <Text style={styles.howToPlayHeading}>How to play</Text>
        <Ionicons name="information-circle-outline" size={20} color="#000000" />
      </View>
      <View style={styles.cardsWrap}>
        <View style={styles.hostCardWrap}>
        <Card flat backgroundColor="#FFD11A">
          <View style={styles.cardInner}>
            <Text style={styles.howToPlay}>
              The <Text style={styles.bold}>host</Text> creates the game and adds all target photos and audio clues.
            </Text>
            <Button label="Create game" tone="purple" onPress={() => router.push("/host/create" as never)} />
          </View>
        </Card>
        </View>
        <Card flat backgroundColor="#22D3EE">
          <View style={styles.cardInner}>
            <Text style={styles.howToPlay}>
              The <Text style={styles.bold}>players</Text> join the game, then race to find all targets and submit photo proof before the timer runs out.
            </Text>
            <Button label="Join game" tone="pink" onPress={() => router.push("/player/join" as never)} />
          </View>
        </Card>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { marginBottom: 0 },
  titleBar: {
    alignSelf: "stretch",
    paddingVertical: spacing.sm,
  },
  title: { fontSize: 30, color: "#000000", fontFamily: "Nunito_800ExtraBold", paddingVertical: spacing.sm / 2, paddingHorizontal: spacing.md, marginBottom: 0 },
  subtitle: { paddingHorizontal: spacing.md, fontSize: typography.body, color: colors.subtext, fontFamily: "OpenSans_400Regular" },
  howToPlay: {
    fontSize: typography.body,
    color: colors.text,
    fontFamily: "OpenSans_400Regular",
    lineHeight: 22,
  },
  bold: {
    fontFamily: "Nunito_800ExtraBold",
  },
  cardsWrap: {
    paddingHorizontal: spacing.md,
  },
  hostCardWrap: {
    marginBottom: spacing.sm,
  },
  cardInner: {
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    gap: spacing.md,
  },
  howToPlayHeadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs / 2,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.sm,
  },
  howToPlayHeading: {
    fontSize: 20,
    fontFamily: "Nunito_800ExtraBold",
    color: "#000000",
  },
});
