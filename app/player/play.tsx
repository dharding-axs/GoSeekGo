import { useLocalSearchParams, useRouter } from "expo-router";
import { Audio } from "expo-av";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { Animated, Alert, Image, Modal, NativeScrollEvent, NativeSyntheticEvent, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { createSubmission } from "@/features/submissions/api";
import { JudgedSubmissionResult } from "@/features/submissions/types";
import { getLeaderboard, subscribeLeaderboard } from "@/features/leaderboard/api";
import { LeaderboardEntry } from "@/features/leaderboard/types";
import { listTargets, subscribeTargets } from "@/features/targets/api";
import { Target } from "@/features/targets/types";
import { Button } from "@/components/common/Button";
import { Screen } from "@/components/common/Screen";
import { colors, spacing, typography } from "@/theme";
import { getErrorMessage } from "@/utils/error";

export default function HuntPlayScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    huntId?: string;
    huntName?: string;
    huntCreatedAt?: string;
    timerLimitSeconds?: string;
    playerId?: string;
    displayName?: string;
  }>();
  const huntId = params.huntId ?? "";
  const playerId = params.playerId ?? "";
  const huntName = Array.isArray(params.huntName) ? (params.huntName[0] ?? "Unknown Game") : (params.huntName ?? "Unknown Game");
  const { width } = useWindowDimensions();
  const carouselItemWidth = Math.round(width * 0.75);
  const carouselSnapInterval = carouselItemWidth + spacing.sm;
  const carouselSideInset = Math.max(0, Math.round((width - carouselItemWidth) / 2));

  const [targets, setTargets] = useState<Target[]>([]);
  const [selectedTargetId, setSelectedTargetId] = useState<string>("");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [statusByTargetId, setStatusByTargetId] = useState<Record<string, JudgedSubmissionResult["ai_result"]>>({});
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [showCompletionOverlay, setShowCompletionOverlay] = useState(false);
  const [completionElapsedSeconds, setCompletionElapsedSeconds] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());
  const [clueSound, setClueSound] = useState<Audio.Sound | null>(null);
  const [playingClueTargetId, setPlayingClueTargetId] = useState<string | null>(null);
  const [expandedImageUri, setExpandedImageUri] = useState<string | null>(null);
  const [proximityHint, setProximityHint] = useState<string | null>(null);
  const proximityTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentZoneRef = useRef<"hot" | "warm" | null>(null);
  const closestDistanceFtRef = useRef<number>(Infinity);
  const activeTargetRef = useRef<Target | null>(null);
  const imageOpacity = useRef(new Animated.Value(1)).current;
  const carouselSnapOffsets = targets.map((_, index) => {
    if (index === 0) return 0;
    return Math.max(0, index * carouselSnapInterval - carouselSideInset);
  });

  const timerLimitSeconds = Number(normalizeParam(params.timerLimitSeconds));
  const huntCreatedAt = normalizeParam(params.huntCreatedAt);

  useEffect(() => {
    if (!huntId) return;
    void refreshTargets();
    const unsubscribeTargets = subscribeTargets(huntId, () => {
      void refreshTargets();
    });
    return () => {
      unsubscribeTargets();
    };
  }, [huntId]);

  useEffect(() => {
    if (!huntId) return;
    void refreshLeaderboard();
    const unsubscribe = subscribeLeaderboard(huntId, () => {
      void refreshLeaderboard();
    });
    return () => unsubscribe();
  }, [huntId]);

  useEffect(() => {
    if (!Number.isFinite(timerLimitSeconds) || timerLimitSeconds <= 0) return;
    if (completionElapsedSeconds != null) return;
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, [timerLimitSeconds, completionElapsedSeconds]);

  useEffect(() => {
    return () => {
      if (!clueSound) return;
      void clueSound.unloadAsync().catch(() => {
        // Ignore unload failures on unmount.
      });
    };
  }, [clueSound]);

  useEffect(() => {
    activeTargetRef.current = activeTarget;
    currentZoneRef.current = null;
    closestDistanceFtRef.current = Infinity;
    setProximityHint(null);
    imageOpacity.setValue(1);
    if (proximityTimeoutRef.current) clearTimeout(proximityTimeoutRef.current);
  }, [activeTarget?.id]);

  useEffect(() => {
    let subscription: Location.LocationSubscription | null = null;

    const startWatching = async () => {
      const { status: existing } = await Location.getForegroundPermissionsAsync();
      if (existing !== "granted") {
        await new Promise<void>((resolve) => {
          Alert.alert(
            "Enable proximity clues?",
            "Allow location access to get hot and cold hints as you search for targets.",
            [
              { text: "Skip", style: "cancel", onPress: resolve },
              { text: "Allow", onPress: resolve },
            ],
          );
        });
      }
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") return;
      try {
        subscription = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.High, distanceInterval: 0 },
          (location) => {
            const target = activeTargetRef.current;
            if (target?.reference_latitude == null || target?.reference_longitude == null) return;

          const distFt = getDistanceFeet(
            location.coords.latitude,
            location.coords.longitude,
            target.reference_latitude,
            target.reference_longitude,
          );

          const prevZone = currentZoneRef.current;
          const nextZone = resolveZone(distFt, prevZone);
          currentZoneRef.current = nextZone;

          if (nextZone !== null) {
            closestDistanceFtRef.current = Math.min(closestDistanceFtRef.current, distFt);
          }

          let nextHint: string | null = null;
          if (nextZone === "hot" && prevZone !== "hot") {
            nextHint = "🔥 Hot";
          } else if (nextZone === "warm" && prevZone !== "warm") {
            nextHint = "🔥 Warmer";
          } else if (nextZone === null && prevZone !== null && distFt > closestDistanceFtRef.current + 3) {
            nextHint = "🥶 Cooler";
            closestDistanceFtRef.current = Infinity;
          }

          if (nextHint !== null) {
            if (proximityTimeoutRef.current) clearTimeout(proximityTimeoutRef.current);
            setProximityHint(nextHint);
            Animated.timing(imageOpacity, { toValue: 0.25, duration: 300, useNativeDriver: true }).start();
            proximityTimeoutRef.current = setTimeout(() => {
              setProximityHint(null);
              Animated.timing(imageOpacity, { toValue: 1, duration: 500, useNativeDriver: true }).start();
            }, 3000);
          }
          },
        );
      } catch {
        // Location watching unavailable on this device.
      }
    };

    void startWatching();

    return () => {
      subscription?.remove();
      if (proximityTimeoutRef.current) clearTimeout(proximityTimeoutRef.current);
    };
  }, []);

  const refreshTargets = async () => {
    try {
      const loadedTargets = await listTargets(huntId);
      const activeTargets = loadedTargets.filter((target) => target.is_active);
      setTargets(activeTargets);

      if (activeTargets.length > 0) {
        const stillValid = activeTargets.some((target) => target.id === selectedTargetId);
        if (!stillValid) {
          setSelectedTargetId(activeTargets[0].id);
          setCurrentIndex(0);
        } else {
          const index = activeTargets.findIndex((target) => target.id === selectedTargetId);
          setCurrentIndex(index >= 0 ? index : 0);
        }
      } else {
        setSelectedTargetId("");
        setCurrentIndex(0);
      }
    } catch (error) {
      Alert.alert("Unable to load targets", getErrorMessage(error));
    }
  };

  const onTakePhoto = async (targetId: string) => {
    setSelectedTargetId(targetId);
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (permission.status !== "granted") {
      Alert.alert("Permission required", "Allow camera access to capture finds.");
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.8 });
    if (result.canceled || result.assets.length === 0) return;
    setImageUri(result.assets[0].uri);
  };

  const onSubmit = async (targetId: string) => {
    if (!huntId || !playerId) {
      Alert.alert("Missing player context", "Rejoin the hunt and try again.");
      return;
    }
    if (!targetId) {
      Alert.alert("Select a target", "Pick a target before submitting.");
      return;
    }
    if (selectedTargetId !== targetId) {
      Alert.alert("Photo proof required", "Tap Photo proof on this target before submitting.");
      return;
    }
    if (!imageUri) {
      Alert.alert("Add a photo", "Take or choose a photo first.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await createSubmission({
        huntId,
        playerId,
        targetId,
        imageUri,
      });
      if (result.judged) {
        setStatusByTargetId((prev) => ({ ...prev, [targetId]: result.judged?.ai_result ?? "rejected" }));
      }
      setImageUri(null);
      if (result.judged) {
        Alert.alert(
          "Judged!",
          `${result.judged.ai_result.toUpperCase()} • ${result.judged.judge_reason}`,
        );
      } else {
        Alert.alert("Submitted!", "Photo uploaded. Judging is temporarily unavailable.");
      }
    } catch (error) {
      Alert.alert("Submission failed", getErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  const stopCluePlayback = async () => {
    if (clueSound) {
      await clueSound.stopAsync().catch(() => {
        // Ignore stop failures when clip is already stopped.
      });
      await clueSound.unloadAsync().catch(() => {
        // Ignore unload failures.
      });
      setClueSound(null);
    }
    setPlayingClueTargetId(null);
  };

  const onToggleClueAudio = async (target: Target) => {
    const clueAudioUrl = target.clue_audio_signed_url ?? null;
    if (!clueAudioUrl) {
      Alert.alert("No audio clue yet", "The host has not attached an audio clue for this target.");
      return;
    }

    if (playingClueTargetId === target.id) {
      await stopCluePlayback();
      return;
    }

    await stopCluePlayback();

    try {
      const { sound } = await Audio.Sound.createAsync({ uri: clueAudioUrl });
      sound.setOnPlaybackStatusUpdate((status) => {
        if (!status.isLoaded) return;
        if (status.didJustFinish) {
          void sound.unloadAsync().catch(() => {
            // Ignore unload failures at playback end.
          });
          setClueSound(null);
          setPlayingClueTargetId(null);
        }
      });
      await sound.playAsync();
      setClueSound(sound);
      setPlayingClueTargetId(target.id);
    } catch (error) {
      Alert.alert("Unable to play clue", getErrorMessage(error));
    }
  };

  const onCarouselScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (targets.length === 0) return;
    const offsetX = event.nativeEvent.contentOffset.x;
    const nearestIndex = carouselSnapOffsets.reduce((bestIndex, snapOffset, index) => {
      const bestDistance = Math.abs(offsetX - carouselSnapOffsets[bestIndex]);
      const currentDistance = Math.abs(offsetX - snapOffset);
      return currentDistance < bestDistance ? index : bestIndex;
    }, 0);
    const boundedIndex = Math.max(0, Math.min(nearestIndex, targets.length - 1));
    setCurrentIndex(boundedIndex);
    const nextTargetId = targets[boundedIndex]?.id ?? "";
    if (nextTargetId && nextTargetId !== selectedTargetId) {
      setSelectedTargetId(nextTargetId);
      setImageUri(null);
    }
  };

  const refreshLeaderboard = async () => {
    try {
      const rows = await getLeaderboard(huntId);
      setLeaderboard(rows);
      if (targets.length > 0 && rows.some((entry) => entry.items_found_count >= targets.length)) {
        setShowCompletionOverlay(true);
      }
    } catch {
      // Keep game playable even if leaderboard fetch fails.
    }
  };

  const activeTarget = targets[currentIndex] ?? null;
  const activeTargetStatus = activeTarget ? statusByTargetId[activeTarget.id] : undefined;
  const foundCount = Object.values(statusByTargetId).filter((status) => status === "accepted").length;
  const hasCompletedAllTargets = targets.length > 0 && foundCount >= targets.length;
  const winnerEntry = leaderboard.find((entry) => entry.items_found_count >= targets.length);
  const gameHasWinner = targets.length > 0 && (hasCompletedAllTargets || Boolean(winnerEntry));
  const didAnotherPlayerFinishFirst =
    gameHasWinner &&
    Boolean(winnerEntry?.player_id) &&
    winnerEntry?.player_id !== playerId;
  const winnerName = winnerEntry?.display_name ?? "another player";
  const completionEmoji = didAnotherPlayerFinishFirst ? "😭" : "🏆";
  const completionTitle = didAnotherPlayerFinishFirst
    ? `Better Luck Next Time, ${params.displayName ?? "Player"}`
    : `Congratulations, ${params.displayName ?? "Player"}!`;
  const liveRemainingSeconds = getRemainingSeconds(timerLimitSeconds, huntCreatedAt, nowMs);
  const liveElapsedSeconds = getElapsedSeconds(huntCreatedAt, nowMs);
  const finalElapsedSeconds = completionElapsedSeconds ?? liveElapsedSeconds;
  const completionSubtitle = didAnotherPlayerFinishFirst
    ? `You were not able to find all of the targets before ${winnerName}.`
    : `You have found all of the targets in this game within ${formatElapsedLabel(finalElapsedSeconds)}.`;
  const frozenRemainingSeconds =
    completionElapsedSeconds != null ? getRemainingFromElapsed(timerLimitSeconds, completionElapsedSeconds) : liveRemainingSeconds;
  const showTimer = frozenRemainingSeconds != null;

  useEffect(() => {
    if (!gameHasWinner) return;
    if (hasCompletedAllTargets && completionElapsedSeconds == null) {
      setCompletionElapsedSeconds(liveElapsedSeconds);
    }
    void refreshLeaderboard();
    setShowCompletionOverlay(true);
  }, [gameHasWinner, hasCompletedAllTargets, completionElapsedSeconds, liveElapsedSeconds]);

  return (
    <Screen gradientColors={["#000000", "#6d28d9"]}>
      <ScrollView style={styles.scroll}>
        <View style={styles.titleRow}>
          <View style={styles.titleWrap}>
            <Text style={styles.title}>{huntName}</Text>
            <Text style={styles.playerInTitle}>Player: {params.displayName ?? "Unknown Player"}</Text>
          </View>
        </View>
        <View style={styles.contentWrap}>
          {showTimer ? (
            <View style={styles.timerCard}>
              <Ionicons name="time-outline" size={16} color={colors.text} />
              <Text style={styles.timerText}>Timer: {formatDuration(frozenRemainingSeconds)}</Text>
            </View>
          ) : null}
          <Text style={styles.sectionTitle}>Find these targets ({foundCount} of {targets.length})</Text>
          {targets.length === 0 ? <Text style={styles.empty}>No active targets yet. Ask host to add targets.</Text> : null}
          {targets.length > 0 ? (
            <>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                snapToOffsets={carouselSnapOffsets}
                decelerationRate="fast"
                contentContainerStyle={[styles.carouselContent, { paddingRight: carouselSideInset }]}
                onMomentumScrollEnd={onCarouselScrollEnd}
                style={styles.carousel}
              >
                {targets.map((target) => (
                  <View key={target.id} style={[styles.carouselSlide, { width: carouselItemWidth }]}>
                    {(() => {
                      const isAccepted = statusByTargetId[target.id] === "accepted";
                      const isSelected = selectedTargetId === target.id;
                      return (
                    <Pressable
                      style={[
                        styles.targetCard,
                        isAccepted ? styles.targetCardAccepted : null,
                        isSelected && !isAccepted ? styles.targetCardActive : null,
                      ]}
                      onPress={() => setSelectedTargetId(target.id)}
                    >
                      {target.reference_image_signed_url ? (
                        <Pressable style={styles.targetImageWrap} onPress={() => setExpandedImageUri(target.reference_image_signed_url ?? null)} accessibilityRole="button" accessibilityLabel="Expand target photo">
                          <Animated.Image
                            source={{ uri: target.reference_image_signed_url }}
                            style={[styles.targetImage, target.id === activeTarget?.id ? { opacity: imageOpacity } : null]}
                          />
                          {target.id === activeTarget?.id && proximityHint ? (
                            <View style={styles.proximityOverlay}>
                              <Text style={styles.proximityLabel}>{proximityHint}</Text>
                            </View>
                          ) : (
                            <>
                              <View style={styles.targetPopoutBadge}>
                                <Ionicons name="expand-outline" size={16} color="#111111" />
                              </View>
                              {target.reference_latitude != null ? (
                                <View style={styles.geoActiveBadge}>
                                  <Ionicons name="location" size={12} color="#6d28d9" />
                                </View>
                              ) : null}
                            </>
                          )}
                        </Pressable>
                      ) : (
                        <View style={styles.targetImageFallback}>
                          <Text style={styles.targetImageFallbackText}>No photo</Text>
                        </View>
                      )}
                      <Text style={[styles.targetName, selectedTargetId === target.id ? styles.targetNameActive : null]}>{target.name}</Text>
                      {selectedTargetId === target.id && imageUri ? <Image source={{ uri: imageUri }} style={styles.proofPreview} /> : null}
                      {statusByTargetId[target.id] === "accepted" ? (
                        <View style={styles.completedStateWrap}>
                          <View style={styles.completedCheckCircle}>
                            <Ionicons name="checkmark" size={28} color="#ffffff" />
                          </View>
                        </View>
                      ) : (
                        <View style={styles.targetActions}>
                          <Button
                            label="Take photo as proof"
                            onPress={() => void onTakePhoto(target.id)}
                            leftIcon={<Ionicons name="camera-outline" size={18} color="#ffffff" />}
                          />
                          {target.clue_audio_signed_url ? (
                            <Button
                              label={playingClueTargetId === target.id ? "Stop clue" : "Listen to clue"}
                              onPress={() => void onToggleClueAudio(target)}
                              leftIcon={<Ionicons name={playingClueTargetId === target.id ? "stop-circle-outline" : "play-circle-outline"} size={18} color="#ffffff" />}
                            />
                          ) : null}
                          <Button
                            label="Submit target"
                            onPress={() => void onSubmit(target.id)}
                            loading={submitting && selectedTargetId === target.id}
                            disabled={submitting || selectedTargetId !== target.id || !imageUri}
                            tone="purple"
                          />
                        </View>
                      )}
                    </Pressable>
                      );
                    })()}
                  </View>
                ))}
              </ScrollView>
              <View style={styles.dotsRow}>
                {targets.map((target, index) => (
                  <View key={target.id} style={[styles.dot, index === currentIndex ? styles.dotActive : null]} />
                ))}
              </View>
            </>
          ) : null}
          <View style={styles.statusContainer}>
            <View style={[styles.resultPill, pillStyle(statusToUiState(activeTargetStatus))]}>
              <Text style={styles.resultTitle}>{statusTitle(activeTarget?.name, activeTargetStatus)}</Text>
              <Text style={styles.resultReason}>{statusDescription(activeTargetStatus)}</Text>
            </View>
          </View>
        </View>
      </ScrollView>

      <Modal visible={Boolean(expandedImageUri)} transparent animationType="fade" onRequestClose={() => setExpandedImageUri(null)}>
        <View style={styles.fullscreenOverlay}>
          <Pressable style={styles.fullscreenClose} onPress={() => setExpandedImageUri(null)} accessibilityRole="button" accessibilityLabel="Close fullscreen photo">
            <Ionicons name="close" size={24} color="#ffffff" />
          </Pressable>
          {expandedImageUri ? <Image source={{ uri: expandedImageUri }} style={styles.fullscreenImage} resizeMode="contain" /> : null}
        </View>
      </Modal>

      <Modal visible={showCompletionOverlay} animationType="fade" transparent={false}>
        <View style={styles.overlayContainer}>
          <View style={styles.overlayTopSpacer} />
          <Text style={styles.overlayEmoji}>{completionEmoji}</Text>
          <Text style={styles.overlayTitle}>{completionTitle}</Text>
          <Text style={styles.overlaySubtitle}>{completionSubtitle}</Text>

          <Text style={styles.overlayLeaderboardTitle}>Leaderboard</Text>
          <View style={styles.overlayLeaderboardList}>
            {leaderboard.length > 0 ? (
              leaderboard.map((entry, index) => (
                <View key={entry.player_id} style={styles.overlayLeaderboardRow}>
                  <Text style={styles.overlayLeaderboardText}>#{index + 1} {entry.display_name}</Text>
                  <Text style={styles.overlayLeaderboardText}>{entry.items_found_count} accepted</Text>
                </View>
              ))
            ) : (
              <Text style={styles.overlayEmpty}>No leaderboard entries yet.</Text>
            )}
          </View>

          <View style={styles.overlayActions}>
            <Button
              label="Close"
              onPress={() => {
                setShowCompletionOverlay(false);
                router.replace("/" as never);
              }}
            />
          </View>
        </View>
      </Modal>

    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { marginTop: -spacing.lg, marginHorizontal: -spacing.md },
  contentWrap: { paddingHorizontal: spacing.md },
  titleRow: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: spacing.sm,
    marginBottom: spacing.sm,
    backgroundColor: "#000000",
    paddingLeft: spacing.md,
    paddingRight: spacing.md,
    paddingVertical: spacing.sm,
  },
  titleWrap: {
    justifyContent: "center",
  },
  title: { fontSize: typography.title, color: "#ffffff", fontFamily: "OpenSans_700Bold" },
  playerInTitle: { marginTop: spacing.xs / 2, color: "#ffffff", fontSize: typography.body, fontFamily: "OpenSans_400Regular" },
  timerCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#ffffff",
    padding: spacing.sm,
  },
  timerText: { color: colors.text, fontSize: typography.body, fontWeight: "700" },
  sectionTitle: {
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
    fontSize: typography.subtitle,
    color: "#ffffff",
    fontFamily: "OpenSans_700Bold",
  },
  carousel: { marginTop: spacing.xs },
  carouselContent: { alignItems: "stretch" },
  carouselSlide: { marginRight: spacing.sm },
  targetCard: {
    width: "100%",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm,
    backgroundColor: "#fafafa",
  },
  targetCardActive: {
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 5,
  },
  targetCardAccepted: { borderColor: "#86efac", backgroundColor: "#ecfdf5" },
  targetImageWrap: {
    borderRadius: 10,
    overflow: "hidden",
    marginBottom: spacing.sm,
  },
  targetImage: {
    width: "100%",
    height: 120,
    borderRadius: 10,
    backgroundColor: "#e5e7eb",
  },
  targetImageFallback: {
    width: "100%",
    height: 120,
    borderRadius: 10,
    backgroundColor: "#e5e7eb",
    marginBottom: spacing.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  targetImageFallbackText: { color: colors.subtext, fontWeight: "600" },
  proximityOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
  },
  proximityLabel: {
    fontSize: 20,
    fontFamily: "OpenSans_700Bold",
    color: "#ffffff",
    textShadowColor: "rgba(0,0,0,0.7)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  targetPopoutBadge: {
    position: "absolute",
    top: spacing.xs,
    right: spacing.xs,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "rgba(255,255,255,0.9)",
    alignItems: "center",
    justifyContent: "center",
  },
  geoActiveBadge: {
    position: "absolute",
    top: spacing.xs,
    left: spacing.xs,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "rgba(255,255,255,0.9)",
    alignItems: "center",
    justifyContent: "center",
  },
  targetName: { color: colors.text, fontWeight: "700", marginBottom: spacing.xs, fontSize: typography.body },
  targetNameActive: { color: colors.text },
  targetClue: { color: colors.subtext, fontSize: 13, fontFamily: "OpenSans_400Regular" },
  proofPreview: {
    width: "100%",
    height: 100,
    borderRadius: 12,
    marginTop: spacing.sm,
    backgroundColor: "#e5e7eb",
  },
  targetActions: { marginTop: spacing.sm, gap: spacing.xs },
  completedStateWrap: { marginTop: spacing.sm, alignItems: "center", justifyContent: "center" },
  completedCheckCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "#15803d",
    alignItems: "center",
    justifyContent: "center",
  },
  dotsRow: { marginTop: spacing.sm, marginBottom: spacing.sm, flexDirection: "row", justifyContent: "center", gap: spacing.xs },
  dot: { width: 8, height: 8, borderRadius: 999, backgroundColor: "#d4d4d8" },
  dotActive: { backgroundColor: colors.text, width: 18 },
  empty: { marginTop: spacing.sm, color: colors.subtext, fontFamily: "OpenSans_400Regular" },
  statusContainer: { width: "100%" },
  actions: { marginTop: spacing.md, marginBottom: spacing.sm },
  resultPill: {
    marginTop: spacing.sm,
    borderRadius: 10,
    padding: spacing.sm,
    borderWidth: 1,
  },
  resultTitle: { color: colors.text, fontWeight: "700", marginBottom: spacing.xs },
  resultReason: { color: colors.subtext, fontSize: 13, fontFamily: "OpenSans_400Regular" },
  fullscreenOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.95)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xl,
  },
  fullscreenImage: {
    width: "100%",
    height: "100%",
  },
  fullscreenClose: {
    position: "absolute",
    top: spacing.xl,
    right: spacing.md,
    zIndex: 2,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  overlayContainer: {
    flex: 1,
    backgroundColor: "#ffffff",
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xl,
  },
  overlayTopSpacer: { height: 48 },
  overlayEmoji: {
    textAlign: "center",
    fontSize: 46,
    marginBottom: spacing.sm,
  },
  overlayTitle: {
    fontSize: typography.title,
    fontFamily: "OpenSans_700Bold",
    color: colors.text,
    marginBottom: spacing.sm / 2,
    textAlign: "center",
  },
  overlaySubtitle: {
    color: colors.text,
    fontSize: typography.body,
    marginBottom: spacing.lg,
    textAlign: "center",
    fontFamily: "OpenSans_400Regular",
  },
  overlayLeaderboardTitle: {
    color: colors.text,
    fontSize: typography.subtitle,
    fontFamily: "OpenSans_700Bold",
    marginBottom: spacing.sm,
  },
  overlayLeaderboardList: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    backgroundColor: "#fafafa",
  },
  overlayLeaderboardRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  overlayLeaderboardText: { color: colors.text, fontSize: typography.body, fontWeight: "600" },
  overlayEmpty: { color: colors.subtext, fontSize: typography.body, paddingVertical: spacing.md },
  overlayActions: { marginTop: spacing.lg },
});

function pillStyle(result: "accepted" | "try_again" | "not_submitted") {
  if (result === "accepted") {
    return { backgroundColor: "#ecfdf5", borderColor: "#86efac" };
  }
  if (result === "try_again") {
    return { backgroundColor: "#fef2f2", borderColor: "#fca5a5" };
  }
  return { backgroundColor: "#f8fafc", borderColor: "#cbd5e1" };
}

function statusToUiState(result: JudgedSubmissionResult["ai_result"] | undefined): "accepted" | "try_again" | "not_submitted" {
  if (result === "accepted") return "accepted";
  if (result === "rejected" || result === "uncertain") return "try_again";
  return "not_submitted";
}

function statusTitle(itemName: string | undefined, result: JudgedSubmissionResult["ai_result"] | undefined) {
  const state = statusToUiState(result);
  if (state === "accepted") return `${itemName ?? "Target"} Accepted`;
  if (state === "try_again") return "Try again";
  return `${itemName ?? "Target"} Not submitted`;
}

function statusDescription(result: JudgedSubmissionResult["ai_result"] | undefined) {
  const state = statusToUiState(result);
  if (state === "accepted") return "Accepted (target found!)";
  if (state === "try_again") {
    return "Your image did not quite match the target. Submit another image from a different angle.";
  }
  return "Submit a photo as proof to qualify this image.";
}

function normalizeParam(value: string | string[] | undefined) {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

function getRemainingSeconds(timerLimitSeconds: number, huntCreatedAt: string, nowMs: number) {
  if (!Number.isFinite(timerLimitSeconds) || timerLimitSeconds <= 0) return null;
  const createdAtMs = Date.parse(huntCreatedAt);
  if (!Number.isFinite(createdAtMs)) return null;
  const elapsedSeconds = Math.max(0, Math.floor((nowMs - createdAtMs) / 1000));
  return Math.max(0, timerLimitSeconds - elapsedSeconds);
}

function formatDuration(totalSeconds: number) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function getElapsedSeconds(huntCreatedAt: string, nowMs: number) {
  const createdAtMs = Date.parse(huntCreatedAt);
  if (!Number.isFinite(createdAtMs)) return 0;
  return Math.max(0, Math.floor((nowMs - createdAtMs) / 1000));
}

function formatElapsedLabel(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes} min, ${seconds} seconds`;
}

function getRemainingFromElapsed(timerLimitSeconds: number, elapsedSeconds: number) {
  if (!Number.isFinite(timerLimitSeconds) || timerLimitSeconds <= 0) return null;
  return Math.max(0, timerLimitSeconds - elapsedSeconds);
}

// Resolves the current proximity zone with hysteresis to prevent flickering at boundaries.
// Hot exits at 4ft, warm exits at 11ft — 1ft deadband at each threshold.
function resolveZone(distFt: number, current: "hot" | "warm" | null): "hot" | "warm" | null {
  if (distFt <= 3) return "hot";
  if (current === "hot" && distFt <= 4) return "hot";
  if (distFt <= 10) return "warm";
  if (current === "warm" && distFt <= 11) return "warm";
  return null;
}

function getDistanceFeet(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const meters = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return meters * 3.28084;
}
