import { ensureSession } from "@/lib/supabase/auth";
import { supabase } from "@/lib/supabase/client";
import { LeaderboardEntry } from "./types";

type ScoreRow = {
  player_id: string | null;
  points_total: number | null;
  items_found_count: number | null;
  updated_at: string | null;
};

type TargetClaimRow = {
  player_id: string | null;
};

type AcceptedSubmissionRow = {
  player_id: string | null;
  target_id: string | null;
};

type PlayerRow = {
  id: string | null;
  display_name: string | null;
};

export async function getLeaderboard(huntId: string): Promise<LeaderboardEntry[]> {
  await ensureSession();

  const { data: players, error: playersError } = await supabase
    .from("players")
    .select("id, display_name")
    .eq("hunt_id", huntId)
    .returns<PlayerRow[]>();
  if (playersError) throw playersError;

  const { data: scores, error: scoresError } = await supabase
    .from("scores")
    .select("player_id, points_total, items_found_count, updated_at")
    .eq("hunt_id", huntId)
    .order("items_found_count", { ascending: false })
    .order("updated_at", { ascending: true })
    .returns<ScoreRow[]>();
  if (scoresError) throw scoresError;

  // Source of truth fallback: accepted targets are represented by target_claims.
  // If scores lag behind, use claim counts so leaderboard never shows stale zeros.
  const { data: targetClaims, error: claimsError } = await supabase
    .from("target_claims")
    .select("player_id")
    .eq("hunt_id", huntId)
    .returns<TargetClaimRow[]>();
  if (claimsError) throw claimsError;

  // Accepted submissions are the most direct signal for "accepted targets"
  // even if claim/score rows are delayed or fail to update.
  const { data: acceptedSubmissions, error: acceptedSubmissionsError } = await supabase
    .from("submissions")
    .select("player_id, target_id")
    .eq("hunt_id", huntId)
    .eq("ai_result", "accepted")
    .returns<AcceptedSubmissionRow[]>();
  if (acceptedSubmissionsError) throw acceptedSubmissionsError;

  const scoreByPlayer = new Map(
    (scores ?? [])
      .filter((row) => typeof row.player_id === "string" && row.player_id.length > 0)
      .map((row) => [row.player_id as string, row]),
  );
  const claimCountByPlayer = new Map<string, number>();
  for (const claim of targetClaims ?? []) {
    if (!claim.player_id || typeof claim.player_id !== "string") continue;
    claimCountByPlayer.set(claim.player_id, (claimCountByPlayer.get(claim.player_id) ?? 0) + 1);
  }
  const acceptedTargetIdsByPlayer = new Map<string, Set<string>>();
  for (const row of acceptedSubmissions ?? []) {
    if (!row.player_id || !row.target_id) continue;
    if (typeof row.player_id !== "string" || typeof row.target_id !== "string") continue;
    const existing = acceptedTargetIdsByPlayer.get(row.player_id) ?? new Set<string>();
    existing.add(row.target_id);
    acceptedTargetIdsByPlayer.set(row.player_id, existing);
  }

  const entries = (players ?? []).map((player) => {
    const playerId = typeof player.id === "string" ? player.id : `unknown-${Math.random()}`;
    const score = scoreByPlayer.get(playerId);
    const claimCount = claimCountByPlayer.get(playerId) ?? 0;
    const acceptedCount = acceptedTargetIdsByPlayer.get(playerId)?.size ?? 0;
    const scoreCount = Number(score?.items_found_count ?? 0);
    return {
      player_id: playerId,
      display_name: player.display_name ?? "Player",
      points_total: Number(score?.points_total ?? 0),
      items_found_count: Math.max(scoreCount, claimCount, acceptedCount),
      updated_at: score?.updated_at ?? "",
    };
  });

  return entries.sort((a, b) => {
    if (b.items_found_count !== a.items_found_count) return b.items_found_count - a.items_found_count;
    return b.points_total - a.points_total;
  });
}

export function subscribeLeaderboard(huntId: string, onChange: () => void) {
  const channel = supabase
    .channel(`leaderboard-${huntId}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "scores", filter: `hunt_id=eq.${huntId}` }, onChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "target_claims", filter: `hunt_id=eq.${huntId}` }, onChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "submissions", filter: `hunt_id=eq.${huntId}` }, onChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "players", filter: `hunt_id=eq.${huntId}` }, onChange)
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
