export const RANKED_DURATION_MS = 10_000;
export const RANKED_COUNTDOWN_SEC = 3;
export const MAX_RANKED_CLICKS = 1_000;
export const LEADERBOARD_LIMIT = 15;
export const MAX_NAME_LENGTH = 20;

export type ScoreRow = {
  id: number;
  name: string;
  clicks: number;
  cps: number;
  durationMs: number;
  createdAt: string;
  rank: number;
};
