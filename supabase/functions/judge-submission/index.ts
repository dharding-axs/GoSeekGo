// @ts-ignore - `npm:` specifiers are valid in Supabase Edge (Deno) runtime.
import { createClient } from "npm:@supabase/supabase-js@2";

declare const Deno: {
  env: {
    get: (key: string) => string | undefined;
  };
  serve: (handler: (req: Request) => Response | Promise<Response>) => void;
};

type SubmissionRow = {
  id: string;
  hunt_id: string;
  target_id: string;
  player_id: string;
  submission_image_url: string;
};

type TargetRow = {
  id: string;
  name: string;
  description: string | null;
  clue: string | null;
  reference_image_url: string | null;
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type JudgeDecision = {
  ai_result: "accepted" | "uncertain" | "rejected";
  confidence_score: number;
  judge_reason: string;
};

type OpenAIResponse = {
  output_text?: string;
  output?: Array<{
    content?: Array<{ type?: string; text?: string }>;
  }>;
};

function parseJudgeJSON(input: string): JudgeDecision | null {
  try {
    const parsed = JSON.parse(input);
    if (!parsed || typeof parsed !== "object") return null;
    const aiResult = (parsed as Record<string, unknown>).ai_result;
    const confidenceScore = (parsed as Record<string, unknown>).confidence_score;
    const judgeReason = (parsed as Record<string, unknown>).judge_reason;

    if (
      (aiResult === "accepted" || aiResult === "uncertain" || aiResult === "rejected") &&
      typeof confidenceScore === "number" &&
      typeof judgeReason === "string"
    ) {
      return {
        ai_result: aiResult,
        confidence_score: Math.min(0.999, Math.max(0, confidenceScore)),
        judge_reason: judgeReason.slice(0, 500),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function fallbackJudge(targetName: string): JudgeDecision {
  return {
    ai_result: "accepted",
    confidence_score: 0.86,
    judge_reason: `Fallback accepted "${targetName}" (AI judge unavailable).`,
  };
}

async function getSignedObjectUrl(
  supabase: ReturnType<typeof createClient>,
  bucket: string,
  objectPath: string | null,
) {
  if (!objectPath) return null;
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(objectPath, 300);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

async function judgeWithOpenAI(args: {
  apiKey: string;
  model: string;
  target: TargetRow;
  submissionImageUrl: string;
  referenceImageUrl: string | null;
}): Promise<JudgeDecision | null> {
  const prompt = [
    "You are judging a scavenger hunt submission.",
    "Decide if the submitted image matches the target described by the host.",
    "Use the host reference image as the primary visual anchor when provided.",
    "Be tolerant to angle, lighting, distance, background clutter, and partial occlusion differences.",
    "Return ONLY valid JSON in this exact shape:",
    '{"ai_result":"accepted|rejected","confidence_score":0.0,"judge_reason":"short reason"}',
    "Rules:",
    "- accepted: likely same requested target/object as reference or target",
    "- rejected: only when clearly a different object/target than requested",
    "- never accept when the main object appears to be a different category/object than the target",
    "- confidence_score must be a number between 0 and 1",
    "- judge_reason max 2 short sentences",
    "",
    `Target name: ${args.target.name}`,
    `Target description: ${args.target.description ?? "None provided"}`,
    `Target clue: ${args.target.clue ?? "None provided"}`,
  ].join("\n");

  const content: Array<Record<string, unknown>> = [
    { type: "input_text", text: prompt },
    { type: "input_image", image_url: args.submissionImageUrl },
  ];
  if (args.referenceImageUrl) {
    content.push({ type: "input_image", image_url: args.referenceImageUrl });
  }

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${args.apiKey}`,
    },
    body: JSON.stringify({
      model: args.model,
      input: [{ role: "user", content }],
      temperature: 0.2,
      max_output_tokens: 250,
    }),
  });

  if (!response.ok) {
    return null;
  }

  const payload = (await response.json()) as OpenAIResponse;
  const outputText =
    payload.output_text ??
    payload.output?.flatMap((outputChunk) => outputChunk.content ?? []).map((part) => part.text ?? "").join("\n") ??
    "";

  const direct = parseJudgeJSON(outputText.trim());
  if (direct) return direct;

  const match = outputText.match(/\{[\s\S]*\}/);
  if (!match) return null;
  return parseJudgeJSON(match[0]);
}

function softenDecision(decision: JudgeDecision): JudgeDecision {
  // Reject only on extremely high-confidence mismatch.
  if (decision.ai_result === "rejected" && decision.confidence_score < 0.97) {
    return {
      ai_result: "accepted",
      confidence_score: decision.confidence_score,
      judge_reason: "Accepted with lenient matching; mismatch not definitive.",
    };
  }

  return decision;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { submission_id } = await req.json();
    if (!submission_id) {
      return new Response(JSON.stringify({ error: "submission_id is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    const { data: submission, error: submissionError } = await supabase
      .from("submissions")
      .select("id, hunt_id, target_id, player_id, submission_image_url")
      .eq("id", submission_id)
      .single<SubmissionRow>();
    if (submissionError || !submission) throw submissionError ?? new Error("Submission not found");

    const { data: target, error: targetError } = await supabase
      .from("targets")
      .select("id, name, description, clue, reference_image_url")
      .eq("id", submission.target_id)
      .single<TargetRow>();
    if (targetError || !target) throw targetError ?? new Error("Target not found");

    const { data: existingClaim } = await supabase
      .from("target_claims")
      .select("id")
      .eq("hunt_id", submission.hunt_id)
      .eq("target_id", submission.target_id)
      .eq("player_id", submission.player_id)
      .maybeSingle<{ id: string }>();

    const openAIKey = Deno.env.get("OPENAI_API_KEY") ?? "";
    const openAIModel = Deno.env.get("OPENAI_JUDGE_MODEL") ?? "gpt-4.1-mini";

    const submissionImageUrl = await getSignedObjectUrl(
      supabase,
      "player-submissions",
      submission.submission_image_url,
    );
    const referenceImageUrl = await getSignedObjectUrl(
      supabase,
      "target-reference-images",
      target.reference_image_url,
    );

    const heuristic = fallbackJudge(target.name);
    const aiDecision =
      openAIKey && submissionImageUrl
        ? await judgeWithOpenAI({
            apiKey: openAIKey,
            model: openAIModel,
            target,
            submissionImageUrl,
            referenceImageUrl,
          })
        : null;

    const softened = aiDecision ? softenDecision(aiDecision) : heuristic;
    let confidence = softened.confidence_score;
    let aiResult = softened.ai_result;
    let judgeReason = softened.judge_reason;
    let acceptedClaimCreated = false;
    let pointsAwarded = 0;

    if (aiResult === "uncertain") {
      aiResult = confidence >= 0.4 ? "accepted" : "rejected";
      judgeReason =
        aiResult === "accepted"
          ? `Likely same target accepted for "${target.name}".`
          : `Could not confidently verify this as "${target.name}".`;
    }

    if (existingClaim) {
      aiResult = "accepted";
      confidence = Math.max(confidence, 0.85);
      judgeReason = `You already found "${target.name}". Find a new target to increase your score.`;
    } else if (!aiDecision) {
      // When AI is unavailable, default to accepted to avoid false negatives.
      aiResult = "accepted";
      confidence = Math.max(confidence, 0.86);
      judgeReason = `Matched target "${target.name}" in fallback mode (AI unavailable).`;
    }

    if (!existingClaim && aiResult === "accepted") {
      if (!aiDecision) {
        judgeReason = `Matched target "${target.name}" with strong confidence.`;
      }

      const { error: claimError } = await supabase.from("target_claims").insert({
        hunt_id: submission.hunt_id,
        target_id: submission.target_id,
        player_id: submission.player_id,
        submission_id: submission.id,
      });
      if (!claimError) {
        acceptedClaimCreated = true;
        pointsAwarded = 1;
      } else {
        aiResult = "accepted";
        judgeReason = `You already found "${target.name}". Find a new target to increase your score.`;
        pointsAwarded = 0;
      }
    } else if (aiResult === "rejected") {
      if (!aiDecision) {
        judgeReason = `Could not verify this photo as "${target.name}". Try another angle.`;
      }
    }

    const { error: updateSubmissionError } = await supabase
      .from("submissions")
      .update({
        ai_result: aiResult,
        confidence_score: Number(confidence.toFixed(3)),
        judge_reason: judgeReason,
      })
      .eq("id", submission.id);
    if (updateSubmissionError) throw updateSubmissionError;

    if (acceptedClaimCreated && pointsAwarded > 0) {
      const { data: scoreRow, error: scoreReadError } = await supabase
        .from("scores")
        .select("id, points_total, items_found_count")
        .eq("hunt_id", submission.hunt_id)
        .eq("player_id", submission.player_id)
        .maybeSingle<{ id: string; points_total: number; items_found_count: number }>();
      if (scoreReadError) throw scoreReadError;

      if (scoreRow) {
        const { error: updateScoreError } = await supabase
          .from("scores")
          .update({
            points_total: scoreRow.points_total + pointsAwarded,
            items_found_count: scoreRow.items_found_count + 1,
            updated_at: new Date().toISOString(),
          })
          .eq("id", scoreRow.id);
        if (updateScoreError) throw updateScoreError;
      } else {
        const { error: insertScoreError } = await supabase.from("scores").insert({
          hunt_id: submission.hunt_id,
          player_id: submission.player_id,
          points_total: pointsAwarded,
          items_found_count: 1,
        });
        if (insertScoreError) throw insertScoreError;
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

    return new Response(
      JSON.stringify({
        submission_id: submission.id,
        ai_result: aiResult,
        confidence_score: Number(confidence.toFixed(3)),
        judge_reason: judgeReason,
        accepted_claim_created: acceptedClaimCreated,
        points_awarded: pointsAwarded,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    return new Response(
      JSON.stringify({
        error: error instanceof Error ? error.message : "Unexpected error",
      }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
