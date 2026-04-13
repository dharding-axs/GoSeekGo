import { ensureSession } from "@/lib/supabase/auth";
import { supabase } from "@/lib/supabase/client";
import { CreateTargetInput, Target } from "./types";

const TARGET_REFERENCE_BUCKET = "target-reference-images";
const TARGET_AUDIO_BUCKET = "target-audio-notes";

function safeName(value: string) {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

async function uploadReferenceImage(huntId: string, targetName: string, imageUri: string) {
  const response = await fetch(imageUri);
  const bytes = await response.arrayBuffer();
  const path = `${huntId}/${Date.now()}-${safeName(targetName)}.jpg`;

  const { error } = await supabase.storage.from(TARGET_REFERENCE_BUCKET).upload(path, bytes, {
    contentType: "image/jpeg",
    upsert: false,
  });
  if (error) throw error;

  // Bucket is private in migrations, so we store object path for later signed URL fetch.
  return path;
}

function audioExtensionFromUri(uri: string) {
  const cleanUri = uri.split("?")[0];
  const extension = cleanUri.includes(".") ? cleanUri.slice(cleanUri.lastIndexOf(".")) : "";
  if (extension.length > 0 && extension.length <= 8) return extension.toLowerCase();
  return ".m4a";
}

async function uploadAudioNote(huntId: string, targetName: string, noteKind: "name" | "clue", audioUri: string) {
  const response = await fetch(audioUri);
  const bytes = await response.arrayBuffer();
  const extension = audioExtensionFromUri(audioUri);
  const path = `${huntId}/${Date.now()}-${safeName(targetName)}-${noteKind}${extension}`;

  const { error } = await supabase.storage.from(TARGET_AUDIO_BUCKET).upload(path, bytes, {
    contentType: "audio/mp4",
    upsert: false,
  });
  if (error) throw error;

  return path;
}

function isMissingTargetGeoColumnsError(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const message = "message" in error && typeof (error as { message?: unknown }).message === "string"
    ? (error as { message: string }).message
    : "";
  return message.includes("reference_latitude") || message.includes("schema cache");
}

function isMissingTargetAudioColumnsError(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const message = "message" in error && typeof (error as { message?: unknown }).message === "string"
    ? (error as { message: string }).message
    : "";
  return message.includes("name_audio_url") || message.includes("clue_audio_url") || message.includes("schema cache");
}

export async function createTarget(input: CreateTargetInput): Promise<Target> {
  await ensureSession();

  let referenceImageUrl: string | null = null;
  if (input.imageUri) {
    referenceImageUrl = await uploadReferenceImage(input.huntId, input.name, input.imageUri);
  }
  let nameAudioUrl: string | null = null;
  if (input.nameAudioUri) {
    nameAudioUrl = await uploadAudioNote(input.huntId, input.name, "name", input.nameAudioUri);
  }
  let clueAudioUrl: string | null = null;
  if (input.clueAudioUri) {
    clueAudioUrl = await uploadAudioNote(input.huntId, input.name, "clue", input.clueAudioUri);
  }

  const baseInsert = {
    hunt_id: input.huntId,
    name: input.name,
    description: null,
    clue: input.clue || null,
    points: 1,
    reference_image_url: referenceImageUrl,
    name_audio_url: nameAudioUrl,
    clue_audio_url: clueAudioUrl,
  };

  const withGeoInsert = {
    ...baseInsert,
    reference_latitude: input.referenceLocation?.latitude ?? null,
    reference_longitude: input.referenceLocation?.longitude ?? null,
    reference_location_accuracy_meters: input.referenceLocation?.accuracyMeters ?? null,
    reference_location_captured_at: input.referenceLocation?.capturedAt ?? null,
  };

  let { data, error } = await supabase
    .from("targets")
    .insert(withGeoInsert)
    .select("*")
    .single<Target>();

  if (error && (isMissingTargetGeoColumnsError(error) || isMissingTargetAudioColumnsError(error))) {
    // Backward compatibility for DBs where geotag migration has not been applied yet.
    const retry = await supabase.from("targets").insert(baseInsert).select("*").single<Target>();
    data = retry.data;
    error = retry.error;
  }

  if (error) throw error;
  if (!data) throw new Error("Target insert returned no data");

  // Pre-compute reference embedding in background so player submissions use the fast path.
  if (data.reference_image_url) {
    void supabase.functions.invoke("embed-target-reference", { body: { target_id: data.id } });
  }

  return data;
}

export async function listTargets(huntId: string): Promise<Target[]> {
  await ensureSession();

  const { data, error } = await supabase
    .from("targets")
    .select("*")
    .eq("hunt_id", huntId)
    .order("created_at", { ascending: false })
    .returns<Target[]>();
  if (error) throw error;

  const targets = data ?? [];
  const enriched = await Promise.all(
    targets.map(async (target) => {
      if (!target.reference_image_url) {
        const withNoImage = { ...target, reference_image_signed_url: null };
        if (!target.name_audio_url && !target.clue_audio_url) {
          return { ...withNoImage, name_audio_signed_url: null, clue_audio_signed_url: null };
        }
      }

      let referenceImageSignedUrl: string | null = null;
      if (target.reference_image_url) {
        const { data: signedData, error: signedError } = await supabase
          .storage
          .from(TARGET_REFERENCE_BUCKET)
          .createSignedUrl(target.reference_image_url, 3600);
        if (!signedError && signedData?.signedUrl) {
          referenceImageSignedUrl = signedData.signedUrl;
        }
      }

      let nameAudioSignedUrl: string | null = null;
      if (target.name_audio_url) {
        const { data: signedData, error: signedError } = await supabase
          .storage
          .from(TARGET_AUDIO_BUCKET)
          .createSignedUrl(target.name_audio_url, 3600);
        if (!signedError && signedData?.signedUrl) {
          nameAudioSignedUrl = signedData.signedUrl;
        }
      }

      let clueAudioSignedUrl: string | null = null;
      if (target.clue_audio_url) {
        const { data: signedData, error: signedError } = await supabase
          .storage
          .from(TARGET_AUDIO_BUCKET)
          .createSignedUrl(target.clue_audio_url, 3600);
        if (!signedError && signedData?.signedUrl) {
          clueAudioSignedUrl = signedData.signedUrl;
        }
      }

      return {
        ...target,
        reference_image_signed_url: referenceImageSignedUrl,
        name_audio_signed_url: nameAudioSignedUrl,
        clue_audio_signed_url: clueAudioSignedUrl,
      }
    }),
  );

  return enriched;
}

export function subscribeTargets(huntId: string, onChange: () => void) {
  const channel = supabase
    .channel(`targets-${huntId}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "targets", filter: `hunt_id=eq.${huntId}` }, onChange)
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
