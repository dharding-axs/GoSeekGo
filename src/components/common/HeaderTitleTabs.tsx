import { usePathname, useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, spacing } from "@/theme";

type Tab = {
  label: string;
  href: "/" | "/host/create" | "/player/join";
  match: (path: string) => boolean;
};

const tabs: Tab[] = [
  { label: "Home", href: "/", match: (path) => path === "/" },
  { label: "Host", href: "/host/create", match: (path) => path.startsWith("/host") },
  { label: "Player", href: "/player/join", match: (path) => path.startsWith("/player") },
];

export function HeaderTitleTabs() {
  const router = useRouter();
  const pathname = usePathname();

  return (
    <View style={styles.wrap}>
      {tabs.map((tab) => {
        const active = tab.match(pathname);
        return (
          <Pressable key={tab.label} style={[styles.tab, active ? styles.tabActive : null]} onPress={() => router.push(tab.href)}>
            <Text style={[styles.tabText, active ? styles.tabTextActive : null]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    backgroundColor: "rgba(255,255,255,0.15)",
    borderRadius: 999,
    padding: 3,
    gap: 4,
  },
  tab: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: 999,
  },
  tabActive: {
    backgroundColor: "#ffffff",
  },
  tabText: {
    color: "rgba(255,255,255,0.7)",
    fontWeight: "600",
    fontSize: 13,
  },
  tabTextActive: {
    color: "#4C1D95",
  },
});
