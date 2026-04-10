import { getHuntByCode } from "@/features/hunts/api";
import { Hunt } from "@/features/hunts/types";
import { ensureSession } from "@/lib/supabase/auth";
import { supabase } from "@/lib/supabase/client";
import { JoinHuntInput, Player } from "./types";

export type JoinHuntResult = {
  hunt: Hunt;
  player: Player;
};

export async function joinHunt(input: JoinHuntInput): Promise<JoinHuntResult> {
  await ensureSession();
  const hunt = await getHuntByCode(input.code.trim());
  if (!hunt) throw new Error("Invalid hunt code.");

  const { data, error } = await supabase
    .from("players")
    .insert({
      hunt_id: hunt.id,
      display_name: input.displayName.trim(),
      team_name: input.teamName?.trim() || null,
    })
    .select("*")
    .single<Player>();
  if (error) throw error;

  const { error: scoreError } = await supabase.from("scores").insert({
    hunt_id: hunt.id,
    player_id: data.id,
    points_total: 0,
    items_found_count: 0,
  });
  if (scoreError && !String(scoreError.message).toLowerCase().includes("duplicate")) {
    throw scoreError;
  }

  await supabase.from("activity_events").insert({
    hunt_id: hunt.id,
    player_id: data.id,
    event_type: "player_joined",
    event_text: `${data.display_name} joined the hunt`,
    metadata: { display_name: data.display_name },
  });

  return { hunt, player: data };
}
