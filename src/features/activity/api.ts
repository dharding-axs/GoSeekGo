import { ensureSession } from "@/lib/supabase/auth";
import { supabase } from "@/lib/supabase/client";
import { ActivityEvent } from "./types";

export async function listActivityEvents(huntId: string, limit = 20): Promise<ActivityEvent[]> {
  await ensureSession();

  const { data, error } = await supabase
    .from("activity_events")
    .select("*, players(display_name)")
    .eq("hunt_id", huntId)
    .order("created_at", { ascending: false })
    .limit(limit)
    .returns<ActivityEvent[]>();
  if (error) throw error;
  return data ?? [];
}

export function subscribeActivityEvents(huntId: string, onChange: () => void) {
  const channel = supabase
    .channel(`activity-${huntId}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "activity_events", filter: `hunt_id=eq.${huntId}` },
      onChange,
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
