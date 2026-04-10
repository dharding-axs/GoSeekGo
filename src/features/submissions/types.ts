export type Submission = {
  id: string;
  hunt_id: string;
  target_id: string;
  player_id: string;
  submission_image_url: string;
  ai_result: "accepted" | "uncertain" | "rejected";
  confidence_score: number | null;
  judge_reason: string | null;
  created_at: string;
};

export type JudgedSubmissionResult = {
  submission_id: string;
  ai_result: "accepted" | "rejected";
  confidence_score: number;
  judge_reason: string;
  accepted_claim_created: boolean;
  points_awarded: number;
};

export type CreateSubmissionInput = {
  huntId: string;
  targetId: string;
  playerId: string;
  imageUri: string;
};

export type CreateSubmissionOutput = {
  submission: Submission;
  judged: JudgedSubmissionResult | null;
};
