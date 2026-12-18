import { LEADERBOARD_LIMIT } from '../../../lib/scores.ts';
import { topScores } from '../store.ts';

export const runtime = 'nodejs';

export function GET(request: Request) {
  const value = new URL(request.url).searchParams.get('limit');
  const limit = value === null ? LEADERBOARD_LIMIT : Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > LEADERBOARD_LIMIT) {
    return Response.json({ error: '取得件数が範囲外です。' }, { status: 400 });
  }

  try {
    return Response.json(topScores(limit), { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Failed to load scores', error);
    return Response.json({ error: 'ランキングを取得できませんでした。' }, { status: 500 });
  }
}
