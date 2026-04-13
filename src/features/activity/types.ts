export type ActivityEvent = {
  id: string;
  hunt_id: string;
  player_id: string | null;
  submission_id: string | null;
  target_id: string | null;
  event_type: string;
  event_text: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  players: { display_name: string } | null;
};
