import { useRouter } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/common/Button";
import { Screen } from "@/components/common/Screen";
import { spacing, typography } from "@/theme";

export default function HomeScreen() {
  const router = useRouter();

  return (
    <Screen>
      <View style={styles.header}>
        <View style={styles.titleBar}>
          <Text style={styles.title}>GoSeekGo</Text>
          <Text style={styles.subtitle}>Photo based scavenger hunt for friends</Text>
        </View>
      </View>

      <View style={styles.howToPlaySection}>
        <View style={styles.howToPlayBlock}>
          <Text style={[styles.howToPlay, styles.howToPlayHeading, styles.howToPlaySentence]}>How to play</Text>
          <Text style={styles.howToPlay}>
            The <Text style={styles.bold}>host</Text> creates the game and adds all target photos and audio clues.
          </Text>
          <View style={styles.bulletButtonWrap}>
            <Button label="Join as game host" onPress={() => router.push("/host/create" as never)} />
          </View>
          <View style={styles.bulletDivider} />
          <Text style={styles.howToPlay}>
            The <Text style={styles.bold}>players</Text> join the game, then race to find all targets and submit photo proof before the timer runs out.
          </Text>
          <View style={styles.bulletButtonWrap}>
            <Button label="Join as game player" onPress={() => router.push("/player/join" as never)} />
          </View>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { marginBottom: 0 },
  titleBar: {
    alignSelf: "stretch",
    backgroundColor: "#000000",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 0,
    marginHorizontal: -spacing.md,
    marginTop: -spacing.lg,
  },
  title: { fontSize: typography.title, color: "#ffffff", fontFamily: "OpenSans_700Bold" },
  subtitle: { marginTop: spacing.xs / 2, fontSize: typography.body, color: "#ffffff", fontFamily: "OpenSans_400Regular" },
  howToPlaySection: {
    marginHorizontal: -spacing.md,
  },
  howToPlay: {
    fontSize: typography.body,
    color: "#ffffff",
    fontFamily: "OpenSans_400Regular",
    lineHeight: 22,
  },
  howToPlayBlock: {
    alignSelf: "stretch",
    paddingHorizontal: spacing.md + 8,
    paddingVertical: spacing.md + 8,
  },
  bold: {
    fontFamily: "OpenSans_700Bold",
  },
  bulletDivider: {
    width: "100%",
    height: 1,
    backgroundColor: "rgba(255,255,255,0.45)",
    marginVertical: 24,
  },
  bulletButtonWrap: {
    marginTop: 24,
  },
  howToPlayHeading: { fontFamily: "OpenSans_700Bold" },
  howToPlaySentence: { marginBottom: 12 },
});
