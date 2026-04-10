import { supabase } from "@/lib/supabase/client";

function fileExtensionFromUri(uri: string) {
  const cleanUri = uri.split("?")[0];
  const dotIndex = cleanUri.lastIndexOf(".");
  if (dotIndex < 0) return "m4a";
  return cleanUri.slice(dotIndex + 1).toLowerCase();
}

function mimeTypeFromExtension(extension: string) {
  if (extension === "webm") return "audio/webm";
  if (extension === "wav") return "audio/wav";
  if (extension === "mp3") return "audio/mpeg";
  return "audio/mp4";
}

function encodeBase64(bytes: Uint8Array) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let output = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i] ?? 0;
    const b = bytes[i + 1] ?? 0;
    const c = bytes[i + 2] ?? 0;
    const triple = (a << 16) | (b << 8) | c;

    output += chars[(triple >> 18) & 63];
    output += chars[(triple >> 12) & 63];
    output += i + 1 < bytes.length ? chars[(triple >> 6) & 63] : "=";
    output += i + 2 < bytes.length ? chars[triple & 63] : "=";
  }
  return output;
}

export async function transcribeAudioToKeywords(audioUri: string, keywordLimit = 6) {
  const response = await fetch(audioUri);
  const buffer = await response.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const extension = fileExtensionFromUri(audioUri);
  const mimeType = mimeTypeFromExtension(extension);
  const audioBase64 = encodeBase64(bytes);

  const { data, error } = await supabase.functions.invoke("transcribe-note", {
    body: {
      audioBase64,
      mimeType,
      keywordLimit,
    },
  });
  if (error) throw error;
  if (!data || typeof data !== "object") throw new Error("Transcription failed.");
  const keywords = "keywords" in data && typeof (data as { keywords?: unknown }).keywords === "string"
    ? (data as { keywords: string }).keywords.trim()
    : "";
  if (!keywords) throw new Error("No speech detected in recording.");
  return keywords;
}
