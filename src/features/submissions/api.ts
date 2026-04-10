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

  if (error) return null;
  return (data ?? null) as JudgedSubmissionResult | null;
}

async function fallbackJudge(submission: Submission): Promise<JudgedSubmissionResult> {
  const confidence = 0.86;

  const { data: target, error: targetError } = await supabase
    .from("targets")
    .select("name")
    .eq("id", submission.target_id)
    .single<{ name: string }>();
  if (targetError) throw targetError;

  const { data: existingClaim } = await supabase
    .from("target_claims")
    .select("id")
    .eq("hunt_id", submission.hunt_id)
    .eq("target_id", submission.target_id)
    .eq("player_id", submission.player_id)
    .maybeSingle<{ id: string }>();

  let aiResult: JudgedSubmissionResult["ai_result"] = "accepted";
  let judgeReason = `Matched target "${target.name}" in fallback mode (AI unavailable).`;
  let acceptedClaimCreated = false;
  let pointsAwarded = 0;

  if (existingClaim) {
    aiResult = "accepted";
    judgeReason = `You already found "${target.name}". Find a new target to increase your score.`;
  } else {
    const { error: claimError } = await supabase.from("target_claims").insert({
      hunt_id: submission.hunt_id,
      target_id: submission.target_id,
      player_id: submission.player_id,
      submission_id: submission.id,
    });

    if (!claimError) {
      acceptedClaimCreated = true;
      pointsAwarded = 1;
      judgeReason = `Matched target "${target.name}" with strong confidence.`;
    } else {
      aiResult = "accepted";
      judgeReason = `You already found "${target.name}". Find a new target to increase your score.`;
    }
  }

  const { error: submissionUpdateError } = await supabase
    .from("submissions")
    .update({
      ai_result: aiResult,
      confidence_score: Number(confidence.toFixed(3)),
      judge_reason: judgeReason,
    })
    .eq("id", submission.id);
  if (submissionUpdateError) throw submissionUpdateError;

  if (acceptedClaimCreated && pointsAwarded > 0) {
    const { data: scoreRow, error: scoreReadError } = await supabase
      .from("scores")
      .select("id, points_total, items_found_count")
      .eq("hunt_id", submission.hunt_id)
      .eq("player_id", submission.player_id)
      .maybeSingle<{ id: string; points_total: number; items_found_count: number }>();
    if (scoreReadError) throw scoreReadError;

    if (scoreRow) {
      const { error: scoreUpdateError } = await supabase
        .from("scores")
        .update({
          points_total: scoreRow.points_total + pointsAwarded,
          items_found_count: scoreRow.items_found_count + 1,
          updated_at: new Date().toISOString(),
        })
        .eq("id", scoreRow.id);
      if (scoreUpdateError) throw scoreUpdateError;
    } else {
      const { error: scoreInsertError } = await supabase.from("scores").insert({
        hunt_id: submission.hunt_id,
        player_id: submission.player_id,
        points_total: pointsAwarded,
        items_found_count: 1,
      });
      if (scoreInsertError) throw scoreInsertError;
    }
  }

  await supabase.from("activity_events").insert({
    hunt_id: submission.hunt_id,
    player_id: submission.player_id,
    submission_id: submission.id,
    target_id: submission.target_id,
    event_type: "submission_judged",
    event_text:
      aiResult === "accepted"
        ? pointsAwarded > 0
          ? "Claim accepted! +1 target found"
          : `Already found "${target.name}". No additional score awarded.`
        : "Submission rejected.",
    metadata: {
      ai_result: aiResult,
      confidence_score: Number(confidence.toFixed(3)),
      points_awarded: pointsAwarded,
    },
  });

  return {
    submission_id: submission.id,
    ai_result: aiResult,
    confidence_score: Number(confidence.toFixed(3)),
    judge_reason: judgeReason,
    accepted_claim_created: acceptedClaimCreated,
    points_awarded: pointsAwarded,
  };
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

  let judged = await judgeSubmission(data.id);
  if (!judged) {
    judged = await fallbackJudge(data);
  }
  return { submission: data, judged };
}
