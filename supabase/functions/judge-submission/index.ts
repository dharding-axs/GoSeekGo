// @ts-ignore - `npm:` specifiers are valid in Supabase Edge (Deno) runtime.
// v12 - fix btoa chunking 2026-04-13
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
  reference_embedding: number[] | null;
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type JudgeDecision = {
  ai_result: "accepted" | "rejected";
  confidence_score: number;
  judge_reason: string;
};

async function getSignedObjectUrl(
  supabase: ReturnType<typeof createClient>,
  bucket: string,
  objectPath: string | null,
) {
  if (!objectPath) return null;
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(objectPath, 300);
  if (error || !data?.signedUrl) {
    console.error(`getSignedObjectUrl error for ${bucket}/${objectPath}: ${error?.message}`);
    return null;
  }
  return data.signedUrl;
}

const CLIP_THRESHOLD = 0.75;


function uint8ToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function clipCompareWithEmbeddingB64(
  serviceUrl: string,
  serviceKey: string,
  referenceEmbedding: number[],
  submissionImageBytes: Uint8Array,
): Promise<number | null> {
  try {
    const b64 = uint8ToBase64(submissionImageBytes);
    const response = await fetch(`${serviceUrl}/compare-with-embedding-b64`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${serviceKey}` },
      body: JSON.stringify({ reference_embedding: referenceEmbedding, submission_b64: b64 }),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) {
      console.error(`CLIP /compare-with-embedding-b64 error: ${response.status}`);
      return null;
    }
    const { similarity } = await response.json() as { similarity: number };
    return similarity;
  } catch (err) {
    console.error(`CLIP /compare-with-embedding-b64 error: ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}

async function clipCompare(
  serviceUrl: string,
  serviceKey: string,
  referenceImageUrl: string,
  submissionImageUrl: string,
): Promise<{ similarity: number; referenceEmbedding: number[] | null } | null> {
  try {
    const response = await fetch(`${serviceUrl}/compare`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${serviceKey}` },
      body: JSON.stringify({ reference_url: referenceImageUrl, submission_url: submissionImageUrl }),
      signal: AbortSignal.timeout(55000),
    });
    if (!response.ok) {
      const body = await response.text();
      console.error(`CLIP /compare error: ${response.status} ${body.slice(0, 200)}`);
      return null;
    }
    const json = await response.json() as { similarity: number; reference_embedding?: number[] };
    return { similarity: json.similarity, referenceEmbedding: json.reference_embedding ?? null };
  } catch (err) {
    console.error(`CLIP /compare fetch error: ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}

function decisionFromSimilarity(similarity: number, targetName: string): JudgeDecision {
  const accepted = similarity >= CLIP_THRESHOLD;
  console.log(`CLIP similarity: ${similarity.toFixed(4)}, threshold: ${CLIP_THRESHOLD}, result: ${accepted ? "accepted" : "rejected"}`);
  return {
    ai_result: accepted ? "accepted" : "rejected",
    confidence_score: Math.min(0.999, similarity),
    judge_reason: accepted
      ? `Visual match confirmed (similarity ${similarity.toFixed(2)}).`
      : `Photo does not closely match "${targetName}" (similarity ${similarity.toFixed(2)}).`,
  };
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
      .select("id, name, description, clue, reference_image_url, reference_embedding")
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

    const submissionImageUrl = await getSignedObjectUrl(
      supabase,
      "player-submissions",
      submission.submission_image_url,
    );

    const clipServiceUrl = Deno.env.get("CLIP_SERVICE_URL") ?? "";
    const clipServiceKey = Deno.env.get("CLIP_SERVICE_KEY") ?? "";

    console.log(`clip=${!!clipServiceUrl} hasEmbedding=${!!(target.reference_embedding?.length)} sub=${!!submissionImageUrl}`);

    let similarity: number | null = null;

    if (clipServiceUrl && submissionImageUrl) {
      if (target.reference_embedding && target.reference_embedding.length > 0) {
        // Fast path: download submission image here (same DC as storage) and send as b64.
        // Eliminates the cross-region download by the CLIP server.
        console.log("Using cached reference embedding — downloading image locally");
        const { data: imgBlob, error: imgError } = await supabase.storage
          .from("player-submissions")
          .download(submission.submission_image_url);
        if (imgError || !imgBlob) {
          console.error(`Image download error: ${imgError?.message}`);
        } else {
          const imgBytes = new Uint8Array(await imgBlob.arrayBuffer());
          similarity = await clipCompareWithEmbeddingB64(
            clipServiceUrl, clipServiceKey,
            target.reference_embedding,
            imgBytes,
          );
        }
      } else {
        // First submission for this target: use /compare (processes both images in parallel).
        // The response includes the reference embedding which we store for future submissions.
        const referenceImageUrl = await getSignedObjectUrl(
          supabase, "target-reference-images", target.reference_image_url,
        );

        if (referenceImageUrl) {
          console.log("First submission — calling /compare and caching reference embedding");
          const result = await clipCompare(clipServiceUrl, clipServiceKey, referenceImageUrl, submissionImageUrl);
          if (result) {
            similarity = result.similarity;
            if (result.referenceEmbedding) {
              void supabase.from("targets").update({ reference_embedding: result.referenceEmbedding }).eq("id", target.id);
            }
          }
        } else {
          console.log("No reference image URL available");
        }
      }
    }

    console.log(`similarity: ${similarity}`);

    // Fall back to accepting when CLIP is unavailable so players aren't stuck.
    const decision: JudgeDecision = similarity !== null
      ? decisionFromSimilarity(similarity, target.name)
      : {
          ai_result: "accepted",
          confidence_score: 0.5,
          judge_reason: `Visual check unavailable — submission accepted for "${target.name}".`,
        };

    let confidence = decision.confidence_score;
    let aiResult = decision.ai_result;
    let judgeReason = decision.judge_reason;
    let acceptedClaimCreated = false;
    let pointsAwarded = 0;

    if (existingClaim) {
      aiResult = "accepted";
      confidence = Math.max(confidence, 0.85);
      judgeReason = `You already found "${target.name}". Find a new target to increase your score.`;
    }

    if (!existingClaim && aiResult === "accepted") {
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
    console.error(`Unexpected error: ${error instanceof Error ? error.message : String(error)}`);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Unexpected error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
