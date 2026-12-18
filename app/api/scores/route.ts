import { MAX_NAME_LENGTH, MAX_RANKED_CLICKS, RANKED_DURATION_MS } from '../../lib/scores.ts';
import { saveScore } from './store.ts';

export const runtime = 'nodejs';

const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function invalid(error: string, status = 400) {
  return Response.json({ error }, { status });
}

export async function POST(request: Request) {
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return invalid('JSON 形式で送信してください。', 415);
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return invalid('送信データが正しくありません。');
  }

  const { runId, clicks, durationMs } = body;
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (name.length > MAX_NAME_LENGTH || !/[^\s\p{Default_Ignorable_Code_Point}]/u.test(name)) {
    return invalid(`名前は1〜${MAX_NAME_LENGTH}文字で入力してください。`);
  }
  if (/[\p{Cc}\p{Cs}\p{Bidi_Control}]/u.test(name)) {
    return invalid('名前に使用できない文字が含まれています。');
  }
  if (typeof runId !== 'string' || !uuidV4.test(runId)) {
    return invalid('計測IDが正しくありません。');
  }
  if (durationMs !== RANKED_DURATION_MS) {
    return invalid('ランキングの計測時間が正しくありません。');
  }
  if (!Number.isInteger(clicks) || clicks < 1 || clicks > MAX_RANKED_CLICKS) {
    return invalid('クリック数が登録範囲外です。');
  }

  try {
    const result = saveScore({ runId: runId.toLowerCase(), name, clicks, durationMs });
    if (!result) return invalid('この計測結果はすでに登録されています。', 409);
    return Response.json(result.score, { status: result.created ? 201 : 200 });
  } catch (error) {
    console.error('Failed to save score', error);
    return invalid('記録を保存できませんでした。', 500);
  }
}
