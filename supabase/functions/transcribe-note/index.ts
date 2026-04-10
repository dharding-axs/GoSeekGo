// @ts-ignore - `npm:` specifiers are valid in Supabase Edge (Deno) runtime.
import { createClient } from "npm:@supabase/supabase-js@2";

declare const Deno: {
  env: {
    get: (key: string) => string | undefined;
  };
  serve: (handler: (req: Request) => Response | Promise<Response>) => void;
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function decodeBase64(base64: string) {
  const raw = atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) {
    bytes[i] = raw.charCodeAt(i);
  }
  return bytes;
}

function toKeywords(text: string, keywordLimit: number) {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  const stopWords = new Set([
    "the", "a", "an", "and", "or", "for", "to", "of", "in", "on", "with", "at", "by", "is", "it", "this", "that",
    "i", "you", "we", "they", "be", "are", "was", "were", "my", "your", "our", "their",
  ]);

  const filtered = words.filter((word) => !stopWords.has(word));
  const source = filtered.length > 0 ? filtered : words;
  return source.slice(0, Math.max(1, keywordLimit)).join(" ");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Missing authorization." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      {
        global: {
          headers: {
            Authorization: authHeader,
          },
        },
      },
    );

    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) {
      return new Response(JSON.stringify({ error: "Unauthorized." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const payload = await req.json();
    const audioBase64 = typeof payload.audioBase64 === "string" ? payload.audioBase64 : "";
    const mimeType = typeof payload.mimeType === "string" ? payload.mimeType : "audio/mp4";
    const keywordLimit = typeof payload.keywordLimit === "number" ? payload.keywordLimit : 6;

    if (!audioBase64) {
      return new Response(JSON.stringify({ error: "audioBase64 is required." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const openAIKey = Deno.env.get("OPENAI_API_KEY") ?? "";
    if (!openAIKey) {
      return new Response(JSON.stringify({ error: "OPENAI_API_KEY is not configured." }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const bytes = decodeBase64(audioBase64);
    const blob = new Blob([bytes], { type: mimeType });
    const form = new FormData();
    form.append("file", blob, "voice-note.m4a");
    form.append("model", "gpt-4o-mini-transcribe");

    const transcriptionResponse = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${openAIKey}`,
      },
      body: form,
    });

    if (!transcriptionResponse.ok) {
      const details = await transcriptionResponse.text();
      return new Response(JSON.stringify({ error: "Transcription request failed.", details }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const transcriptionPayload = await transcriptionResponse.json();
    const transcript = typeof transcriptionPayload?.text === "string" ? transcriptionPayload.text.trim() : "";
    if (!transcript) {
      return new Response(JSON.stringify({ keywords: "" }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const keywords = toKeywords(transcript, keywordLimit);
    return new Response(JSON.stringify({ transcript, keywords }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(
      JSON.stringify({
        error: error instanceof Error ? error.message : "Unexpected error",
      }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
