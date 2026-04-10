import { useLocalSearchParams, useRouter } from "expo-router";
import { Audio } from "expo-av";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { useEffect, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { Alert, Image, Linking, Modal, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/common/Button";
import { Card } from "@/components/common/Card";
import { Screen } from "@/components/common/Screen";
import { TextField } from "@/components/common/TextField";
import { createTarget, listTargets } from "@/features/targets/api";
import { Target, TargetReferenceLocation } from "@/features/targets/types";
import { colors, spacing, typography } from "@/theme";
import { getErrorMessage } from "@/utils/error";

const RECORDING_WAVE_POINTS = 48;
const COMPRESSED_RECORDING_OPTIONS: Audio.RecordingOptions = {
  isMeteringEnabled: true,
  android: {
    extension: ".m4a",
    outputFormat: Audio.AndroidOutputFormat.MPEG_4,
    audioEncoder: Audio.AndroidAudioEncoder.AAC,
    sampleRate: 44100,
    numberOfChannels: 1,
    bitRate: 64000,
  },
  ios: {
    extension: ".m4a",
    outputFormat: Audio.IOSOutputFormat.MPEG4AAC,
    audioQuality: Audio.IOSAudioQuality.MEDIUM,
    sampleRate: 44100,
    numberOfChannels: 1,
    bitRate: 64000,
    linearPCMBitDepth: 16,
    linearPCMIsBigEndian: false,
    linearPCMIsFloat: false,
  },
  web: {
    mimeType: "audio/webm",
    bitsPerSecond: 64000,
  },
};

export default function AddTargetsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ huntId: string; huntCode?: string; huntName?: string }>();
  const [name, setName] = useState("");
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [referenceLocation, setReferenceLocation] = useState<TargetReferenceLocation | null>(null);
  const [targets, setTargets] = useState<Target[]>([]);
  const [loading, setLoading] = useState(false);
  const [clueVoiceNoteUri, setClueVoiceNoteUri] = useState<string | null>(null);
  const [clueVoiceNoteDurationMs, setClueVoiceNoteDurationMs] = useState<number>(0);
  const [recorderVisible, setRecorderVisible] = useState(false);
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingElapsedMs, setRecordingElapsedMs] = useState(0);
  const [waveform, setWaveform] = useState<number[]>(() => Array.from({ length: RECORDING_WAVE_POINTS }, () => 0.08));
  const [previewSound, setPreviewSound] = useState<Audio.Sound | null>(null);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const [expandedImageUri, setExpandedImageUri] = useState<string | null>(null);
  const [geotagPreference, setGeotagPreference] = useState<"unknown" | "enabled" | "disabled">("unknown");
  const [didPromptGeotagging, setDidPromptGeotagging] = useState(false);
  const nextItemNumber = targets.length + 1;

  useEffect(() => {
    if (!params.huntId) return;
    void loadTargets(params.huntId);
  }, [params.huntId]);

  useEffect(() => {
    if (didPromptGeotagging) return;
    setDidPromptGeotagging(true);
    Alert.alert(
      "Enable geotagging?",
      "Turn on geotagging for target photos to unlock warm/cool clues while players search.",
      [
        {
          text: "Not now",
          style: "cancel",
          onPress: () => setGeotagPreference("disabled"),
        },
        {
          text: "Enable geotagging",
          onPress: () => {
            void requestGeotaggingPermission();
          },
        },
      ],
    );
  }, [didPromptGeotagging]);

  useEffect(() => {
    return () => {
      if (!recording) return;
      void recording.stopAndUnloadAsync().catch(() => {
        // Ignore cleanup errors when the screen unmounts.
      });
    };
  }, [recording]);

  useEffect(() => {
    return () => {
      if (!previewSound) return;
      void previewSound.unloadAsync().catch(() => {
        // Ignore cleanup errors when the screen unmounts.
      });
    };
  }, [previewSound]);

  const loadTargets = async (huntId: string) => {
    try {
      const loadedTargets = await listTargets(huntId);
      setTargets(loadedTargets);
    } catch (error) {
      Alert.alert("Unable to load targets", getErrorMessage(error));
    }
  };

  const onCaptureImage = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (permission.status !== "granted") {
      Alert.alert("Permission required", "Please allow camera access.");
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ["images"],
      quality: 0.8,
    });
    if (result.canceled || result.assets.length === 0) return;
    setImageUri(result.assets[0].uri);
    if (geotagPreference === "enabled") {
      const capturedLocation = await getCurrentLocationSnapshot();
      setReferenceLocation(capturedLocation);
    } else {
      setReferenceLocation(null);
    }
  };

  const requestGeotaggingPermission = async () => {
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status === "granted") {
        setGeotagPreference("enabled");
        Alert.alert("Geotagging enabled", "Target photos can now include location for warm/cool clues.");
        return;
      }
      setGeotagPreference("disabled");
      Alert.alert(
        "Geotagging is off",
        "To enable it later, allow location access in your phone settings.",
        [
          { text: "Not now", style: "cancel" },
          {
            text: "Open Settings",
            onPress: () => {
              void Linking.openSettings();
            },
          },
        ],
      );
    } catch {
      setGeotagPreference("disabled");
      Alert.alert("Unable to enable geotagging", "Please try again from phone settings.");
    }
  };

  const onAddTarget = async () => {
    if (!params.huntId) return;
    const resolvedName = name.trim() || `Target ${nextItemNumber}`;

    setLoading(true);
    try {
      await stopPreview();
      const created = await createTarget({
        huntId: params.huntId,
        name: resolvedName,
        imageUri,
        clueAudioUri: clueVoiceNoteUri,
        referenceLocation,
      });
      setTargets((prev) => [{ ...created, reference_image_signed_url: imageUri ?? created.reference_image_signed_url ?? null }, ...prev]);
      setName("");
      setImageUri(null);
      setReferenceLocation(null);
      setClueVoiceNoteUri(null);
      setClueVoiceNoteDurationMs(0);
    } catch (error) {
      Alert.alert("Unable to save target", getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  const pushWaveSample = (nextSample: number) => {
    setWaveform((prev) => [...prev.slice(1), nextSample]);
  };

  const resetWaveform = () => {
    setWaveform(Array.from({ length: RECORDING_WAVE_POINTS }, () => 0.08));
  };

  const onRecordingStatusUpdate = (status: any) => {
    setRecordingElapsedMs(status.durationMillis ?? 0);
    if (!status.isRecording) return;

    if (typeof status.metering === "number") {
      const normalized = Math.max(0.08, Math.min(1, (status.metering + 60) / 60));
      pushWaveSample(normalized);
      return;
    }

    const fallback = 0.22 + Math.abs(Math.sin((status.durationMillis ?? 0) / 220)) * 0.5;
    pushWaveSample(fallback);
  };

  const onOpenRecorder = () => {
    setRecorderVisible(true);
    setRecordingElapsedMs(0);
    resetWaveform();
  };

  const onCloseRecorder = async () => {
    if (isRecording && recording) {
      await recording.stopAndUnloadAsync().catch(() => {
        // Ignore stop failures while closing.
      });
      setRecording(null);
      setIsRecording(false);
    }
    await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true }).catch(() => {
      // Ignore if audio mode cannot be updated.
    });
    setRecorderVisible(false);
  };

  const startVoiceRecording = async () => {
    try {
      const permission = await Audio.requestPermissionsAsync();
      if (!permission.granted) {
        Alert.alert("Permission required", "Please allow microphone access to record a target note.");
        return;
      }

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      const nextRecording = new Audio.Recording();
      await nextRecording.prepareToRecordAsync(COMPRESSED_RECORDING_OPTIONS);
      nextRecording.setProgressUpdateInterval(120);
      nextRecording.setOnRecordingStatusUpdate(onRecordingStatusUpdate);
      await nextRecording.startAsync();

      setRecording(nextRecording);
      setIsRecording(true);
      setRecordingElapsedMs(0);
      resetWaveform();
    } catch (error) {
      Alert.alert("Unable to start recording", getErrorMessage(error));
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true }).catch(() => {
        // Ignore if audio mode cannot be updated after failure.
      });
    }
  };

  const stopAndAttachVoiceRecording = async () => {
    if (!recording) return;
    try {
      const status = await recording.stopAndUnloadAsync();
      const uri = recording.getURI();
      if (!uri) {
        Alert.alert("Recording unavailable", "No audio file was captured. Please try again.");
        return;
      }
      setClueVoiceNoteUri(uri);
      setClueVoiceNoteDurationMs(status.durationMillis || recordingElapsedMs);
      setRecorderVisible(false);
    } catch (error) {
      Alert.alert("Unable to save recording", getErrorMessage(error));
    } finally {
      setRecording(null);
      setIsRecording(false);
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true }).catch(() => {
        // Ignore if audio mode cannot be updated.
      });
    }
  };

  const cancelVoiceRecording = async () => {
    if (!recording) {
      setRecorderVisible(false);
      return;
    }
    await recording.stopAndUnloadAsync().catch(() => {
      // Ignore cancellation errors.
    });
    setRecording(null);
    setIsRecording(false);
    setRecordingElapsedMs(0);
    resetWaveform();
    await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true }).catch(() => {
      // Ignore if audio mode cannot be updated.
    });
    setRecorderVisible(false);
  };

  const stopPreview = async () => {
    if (previewSound) {
      await previewSound.stopAsync().catch(() => {
        // Ignore stop failures when preview is already stopped.
      });
      await previewSound.unloadAsync().catch(() => {
        // Ignore unload failures.
      });
      setPreviewSound(null);
    }
    setIsPreviewPlaying(false);
  };

  const onTogglePreview = async () => {
    if (!clueVoiceNoteUri) return;
    if (isPreviewPlaying) {
      await stopPreview();
      return;
    }

    await stopPreview();
    try {
      const { sound } = await Audio.Sound.createAsync({ uri: clueVoiceNoteUri });
      sound.setOnPlaybackStatusUpdate((status) => {
        if (!status.isLoaded) return;
        if (status.didJustFinish) {
          void sound.unloadAsync().catch(() => {
            // Ignore unload failure at playback end.
          });
          setPreviewSound(null);
          setIsPreviewPlaying(false);
          return;
        }
        setIsPreviewPlaying(Boolean(status.isPlaying));
      });
      await sound.playAsync();
      setPreviewSound(sound);
      setIsPreviewPlaying(true);
    } catch (error) {
      Alert.alert("Unable to play clue audio", getErrorMessage(error));
    }
  };

  return (
    <Screen>
      <ScrollView showsVerticalScrollIndicator={false} style={styles.scroll}>
        <Text style={styles.title}>Add your targets</Text>
        <View style={styles.contentWrap}>
          <Card>
            <TextField
              label={`Target ${nextItemNumber} (optional)`}
              value={name}
              onChangeText={setName}
              placeholder="Disco Duck"
            />
            <Button
              label="Take photo of target"
              onPress={onCaptureImage}
              leftIcon={<Ionicons name="camera-outline" size={18} color="#ffffff" />}
            />
            {imageUri ? (
              <Pressable style={styles.previewWrap} onPress={() => setExpandedImageUri(imageUri)} accessibilityRole="button" accessibilityLabel="Expand target photo">
                <Image source={{ uri: imageUri }} style={styles.preview} />
                <View style={styles.popoutBadge}>
                  <Ionicons name="expand-outline" size={16} color="#111111" />
                </View>
              </Pressable>
            ) : null}
            {imageUri ? (
              <Text style={styles.locationNote}>
                {referenceLocation
                  ? "Location tag captured for this target photo."
                  : geotagPreference === "enabled"
                    ? "Location unavailable; target will save without geotag."
                    : "Geotagging is off. Enable location access for warm/cool clue support."}
              </Text>
            ) : null}
            <View style={styles.buttonGap}>
              <Button
                label={clueVoiceNoteUri ? "Record new audio clue" : "Record audio clue"}
                onPress={onOpenRecorder}
                leftIcon={<Ionicons name="mic-outline" size={18} color="#ffffff" />}
              />
            </View>
            {clueVoiceNoteUri ? (
              <View style={styles.voiceNoteRow}>
                <Text style={styles.voiceNoteLabel}>Clue audio attached ({formatDuration(clueVoiceNoteDurationMs)})</Text>
                <Pressable
                  style={styles.voiceNotePlayButton}
                  onPress={() => void onTogglePreview()}
                  accessibilityRole="button"
                  accessibilityLabel={isPreviewPlaying ? "Stop clue audio preview" : "Play clue audio preview"}
                >
                  <Ionicons name={isPreviewPlaying ? "stop-circle-outline" : "play-circle-outline"} size={18} color="#111111" />
                  <Text style={styles.voiceNotePlayText}>{isPreviewPlaying ? "Stop" : "Listen to clue"}</Text>
                </Pressable>
              </View>
            ) : null}
            <View style={styles.actions}>
              <Button label="Save this target" onPress={onAddTarget} loading={loading} tone="purple" />
            </View>
          </Card>

          <Text style={styles.sectionTitle}>Your saved targets ({targets.length})</Text>
          {targets.length === 0 ? <Text style={styles.empty}>No targets added yet.</Text> : null}
          {targets.map((target) => (
            <Card key={target.id}>
              <View style={styles.savedItemRow}>
                <View style={styles.savedItemInfo}>
                  <Text style={styles.targetName}>{target.name}</Text>
                  {target.clue ? <Text style={styles.targetText}>Clue: {target.clue}</Text> : null}
                </View>
                {target.reference_image_signed_url ? (
                  <Pressable style={styles.savedItemThumbWrap} onPress={() => setExpandedImageUri(target.reference_image_signed_url ?? null)} accessibilityRole="button" accessibilityLabel="Expand saved target photo">
                    <Image source={{ uri: target.reference_image_signed_url }} style={styles.savedItemThumb} />
                    <View style={styles.savedPopoutBadge}>
                      <Ionicons name="expand-outline" size={14} color="#111111" />
                    </View>
                  </Pressable>
                ) : (
                  <View style={styles.savedItemThumbFallback}>
                    <Text style={styles.savedItemThumbFallbackText}>No photo</Text>
                  </View>
                )}
              </View>
            </Card>
          ))}

          <View style={styles.actions}>
            <Button
              label="I'm done adding targets"
              onPress={() =>
                router.push({
                  pathname: "/host/lobby" as never,
                  params: {
                    huntId: params.huntId,
                    huntCode: params.huntCode,
                    huntName: params.huntName,
                  } as never,
                })
              }
            />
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
      <Modal visible={recorderVisible} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => void onCloseRecorder()}>
        <SafeAreaView style={styles.recorderScreen}>
          <View style={styles.recorderHeader}>
            <Pressable style={styles.recorderCloseButton} onPress={() => void onCloseRecorder()} accessibilityRole="button" accessibilityLabel="Close recorder">
              <Ionicons name="close" size={22} color="#111111" />
            </Pressable>
          </View>
          <View style={{ flex: 1 }} />
          <View style={styles.recorderTitleSection}>
            <Text style={styles.recorderTitle}>Record Audio Clue</Text>
            <Text style={styles.recorderSubtitle}>
              Add enough information to point a player in the right direction without revealing too much that gives away the target.
            </Text>
          </View>

          <View style={styles.waveformBox}>
            <View style={styles.waveformRow}>
              {waveform.map((sample, index) => (
                <View key={`wave-${index}`} style={[styles.waveBar, { height: Math.max(4, sample * 55) }]} />
              ))}
            </View>
          </View>

          <Text style={styles.recorderTimer}>{formatDuration(recordingElapsedMs)}</Text>

          <View style={{ flex: 1 }} />

          <View style={styles.recorderActions}>
            {isRecording ? (
              <>
                <Button
                  label="Stop and attach audio"
                  onPress={() => void stopAndAttachVoiceRecording()}
                  leftIcon={<Ionicons name="stop-circle-outline" size={18} color="#ffffff" />}
                />
                <Button label="Close" onPress={() => void onCloseRecorder()} tone="purple" />
              </>
            ) : (
              <>
                <Button
                  label={clueVoiceNoteUri ? "Record new clue" : "Start recording"}
                  onPress={() => void startVoiceRecording()}
                  leftIcon={<Ionicons name="mic-outline" size={18} color="#ffffff" />}
                />
                <Button label="Close" onPress={() => void onCloseRecorder()} tone="purple" />
              </>
            )}
          </View>
        </SafeAreaView>
      </Modal>
    </Screen>
  );
}

async function getCurrentLocationSnapshot(): Promise<TargetReferenceLocation | null> {
  try {
    const permission = await Location.getForegroundPermissionsAsync();
    if (permission.status !== "granted") return null;
    const current = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    return {
      latitude: current.coords.latitude,
      longitude: current.coords.longitude,
      accuracyMeters: current.coords.accuracy ?? null,
      capturedAt: new Date(current.timestamp).toISOString(),
    };
  } catch {
    return null;
  }
}

function formatDuration(durationMs: number) {
  const totalSeconds = Math.max(0, Math.round(durationMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

const styles = StyleSheet.create({
  scroll: { marginTop: -spacing.lg, marginHorizontal: -spacing.md },
  contentWrap: { paddingHorizontal: spacing.md },
  title: {
    alignSelf: "stretch",
    fontSize: typography.title,
    fontFamily: "OpenSans_700Bold",
    color: "#ffffff",
    backgroundColor: "#000000",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 0,
    marginBottom: spacing.md,
  },
  actions: { marginTop: spacing.md, marginBottom: spacing.md },
  buttonGap: { marginTop: spacing.md },
  previewWrap: {
    marginTop: spacing.sm,
    borderRadius: 12,
    overflow: "hidden",
  },
  preview: {
    width: "100%",
    height: 180,
    backgroundColor: "#e5e7eb",
  },
  locationNote: {
    marginTop: spacing.xs,
    color: colors.subtext,
    fontFamily: "OpenSans_400Regular",
    fontSize: 12,
  },
  sectionTitle: {
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
    color: "#ffffff",
    fontSize: typography.subtitle,
    fontFamily: "OpenSans_700Bold",
  },
  empty: { color: "#ffffff", fontFamily: "OpenSans_400Regular" },
  savedItemRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  savedItemInfo: { flex: 1 },
  savedItemThumbWrap: { width: 64, height: 64, borderRadius: 10, overflow: "hidden" },
  savedItemThumb: { width: 64, height: 64, borderRadius: 10, backgroundColor: "#e5e7eb" },
  savedItemThumbFallback: {
    width: 64,
    height: 64,
    borderRadius: 10,
    backgroundColor: "#e5e7eb",
    alignItems: "center",
    justifyContent: "center",
  },
  savedItemThumbFallbackText: { color: colors.subtext, fontSize: 11, fontWeight: "600" },
  targetName: { color: colors.text, fontSize: typography.body, fontWeight: "700", marginBottom: spacing.xs },
  targetText: { color: colors.subtext, marginBottom: spacing.xs, fontFamily: "OpenSans_400Regular" },
  voiceNoteRow: {
    marginTop: spacing.xs,
    marginBottom: spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  voiceNoteLabel: {
    color: colors.subtext,
    fontFamily: "OpenSans_400Regular",
    fontSize: 12,
  },
  voiceNotePlayButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#e5e7eb",
    borderRadius: 999,
    paddingHorizontal: spacing.xs,
    paddingVertical: 4,
  },
  voiceNotePlayText: {
    color: "#111111",
    fontSize: 12,
    fontWeight: "600",
  },
  popoutBadge: {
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
  savedPopoutBadge: {
    position: "absolute",
    top: 4,
    right: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.9)",
    alignItems: "center",
    justifyContent: "center",
  },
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
  recorderScreen: {
    flex: 1,
    backgroundColor: "#f8fafc",
    paddingHorizontal: spacing.md,
    paddingTop: 40,
    paddingBottom: spacing.lg,
  },
  recorderHeader: {
    flexDirection: "row",
    justifyContent: "flex-end",
    marginBottom: spacing.sm,
  },
  recorderTitleSection: {
    alignItems: "center",
    paddingHorizontal: spacing.sm,
  },
  recorderTitle: {
    color: colors.text,
    fontSize: typography.subtitle + 2,
    fontFamily: "OpenSans_700Bold",
    textAlign: "center",
  },
  recorderSubtitle: {
    marginTop: spacing.xs,
    color: colors.subtext,
    fontFamily: "OpenSans_400Regular",
    fontSize: 13,
    textAlign: "center",
  },
  recorderCloseButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#e2e8f0",
    alignItems: "center",
    justifyContent: "center",
  },
  waveformBox: {
    flex: 1,
    borderRadius: 16,
    backgroundColor: "#111111",
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.md,
    justifyContent: "center",
    marginTop: spacing.md,
    marginHorizontal: spacing.md,
  },
  waveformRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 4,
  },
  waveBar: {
    width: 4,
    borderRadius: 999,
    backgroundColor: "#a78bfa",
  },
  recorderTimer: {
    textAlign: "center",
    marginTop: spacing.md,
    marginBottom: spacing.md,
    marginHorizontal: spacing.md,
    color: colors.text,
    fontFamily: "OpenSans_700Bold",
    fontSize: 32,
  },
  recorderActions: {
    gap: spacing.sm,
    marginHorizontal: spacing.md,
  },
});
