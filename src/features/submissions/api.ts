import { ensureSession } from "@/lib/supabase/auth";
import { supabase } from "@/lib/supabase/client";
import { CreateSubmissionInput, CreateSubmissionOutput, JudgedSubmissionResult, Submission } from "./types";

const PLAYER_SUBMISSIONS_BUCKET = "player-submissions";

async function uploadSubmissionImage(huntId: string, playerId: string, targetId: string, imageUri: string) {
  const response = await fetch(imageUri);
  const bytes = await response.arrayBuffer();
  const path = `${huntId}/${playerId}/${targetId}-${Date.now()}.jpg`;

  const { error } = await supabase.storage.from(PLAYER_SUBMISSIONS_BUCKET).upload(path, bytes, {
    contentType: "image/jpeg",
    upsert: false,
  });
  if (error) throw error;

  // Store path in DB; generate signed URLs later when needed.
  return path;
}

async function judgeSubmission(submissionId: string): Promise<JudgedSubmissionResult | null> {
  const { data, error } = await supabase.functions.invoke("judge-submission", {
    body: { submission_id: submissionId },
  });

  if (error) {
    console.error("judge-submission error:", error);
    return null;
  }
  console.log("judge-submission result:", JSON.stringify(data));
  return (data ?? null) as JudgedSubmissionResult | null;
}


export async function listAcceptedSubmissions(huntId: string, playerId: string): Promise<Record<string, JudgedSubmissionResult["ai_result"]>> {
  const { data, error } = await supabase
    .from("submissions")
    .select("target_id, ai_result")
    .eq("hunt_id", huntId)
    .eq("player_id", playerId)
    .eq("ai_result", "accepted");

  if (error) throw error;

  const result: Record<string, JudgedSubmissionResult["ai_result"]> = {};
  for (const row of (data ?? []) as { target_id: string; ai_result: JudgedSubmissionResult["ai_result"] }[]) {
    result[row.target_id] = row.ai_result;
  }
  return result;
}

export async function createSubmission(input: CreateSubmissionInput): Promise<CreateSubmissionOutput> {
  await ensureSession();

  const imagePath = await uploadSubmissionImage(input.huntId, input.playerId, input.targetId, input.imageUri);

  const { data, error } = await supabase
    .from("submissions")
    .insert({
      hunt_id: input.huntId,
      target_id: input.targetId,
      player_id: input.playerId,
      submission_image_url: imagePath,
      ai_result: "uncertain",
    })
    .select("*")
    .single<Submission>();

  if (error) throw error;

  const { error: activityError } = await supabase.from("activity_events").insert({
    hunt_id: input.huntId,
    player_id: input.playerId,
    submission_id: data.id,
    target_id: input.targetId,
    event_type: "submission_created",
    event_text: "New submission uploaded for review",
    metadata: { target_id: input.targetId, ai_result: data.ai_result },
  });
  if (activityError) throw activityError;

  const judged = await judgeSubmission(data.id);
  return { submission: data, judged };
}
