export type HuntStatus = "draft" | "live" | "ended";

export type HuntMode = "solo" | "teams" | "casual";

export type Hunt = {
  id: string;
  code: string;
  name: string;
  status: HuntStatus;
  mode: HuntMode;
  host_user_id: string | null;
  timer_limit_seconds: number | null;
  created_at: string;
  started_at: string | null;
  ended_at: string | null;
};

export type CreateHuntInput = {
  name: string;
  timerLimitSeconds?: number | null;
  hostUserId?: string | null;
};
