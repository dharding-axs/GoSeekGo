export type Player = {
  id: string;
  hunt_id: string;
  display_name: string;
  team_name: string | null;
  joined_at: string;
};

export type JoinHuntInput = {
  code: string;
  displayName: string;
  teamName?: string;
};
