import { memo, useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowUpRight, Check, RefreshCw, Trophy } from 'lucide-react';
import {
  LEADERBOARD_LIMIT, MAX_NAME_LENGTH, MAX_RANKED_CLICKS, RANKED_DURATION_MS, type ScoreRow,
} from './lib/scores';

const scoresUrl = (process.env.NEXT_PUBLIC_API_BASE_URL ?? '').replace(/\/$/, '') + '/api/scores';

export type Registration = { id?: number; rank?: number };

export function ScoreForm({ clicks, onSaved, saving, setSaving }: {
  clicks: number;
  onSaved: (score: Registration) => void;
  saving: boolean;
  setSaving: (value: boolean) => void;
}) {
  const runId = useRef<string | null>(null);
  const [error, setError] = useState('');

  if (!clicks || clicks > MAX_RANKED_CLICKS) {
    return <p>登録できるのは1〜{MAX_RANKED_CLICKS}クリックの記録です。</p>;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const name = String(new FormData(event.currentTarget).get('name') ?? '').trim();
    if (!name) {
      setError('名前を入力してください。');
      return;
    }
    setSaving(true);
    setError('');
    try {
      // 通信に失敗しても、同じ計測結果の再送には同じ ID を使う。
      runId.current ??= crypto.randomUUID();
      const response = await fetch(scoresUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify({
          name, clicks, runId: runId.current, durationMs: RANKED_DURATION_MS,
          cps: clicks * 1000 / RANKED_DURATION_MS,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setError(typeof data?.error === 'string' ? data.error : '登録できませんでした。再度お試しください。');
        return;
      }
      onSaved({ id: data?.id, rank: Number.isInteger(data?.rank) ? data.rank : undefined });
    } catch {
      setError('通信に失敗しました。もう一度登録してください。');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="registration" onSubmit={submit}>
      <label htmlFor="name">ランキングに表示する名前（{MAX_NAME_LENGTH}文字まで）</label>
      <div>
        <input id="name" name="name" placeholder="プレイヤー名" maxLength={MAX_NAME_LENGTH}
          disabled={saving} required autoComplete="off" />
        <button className="primary" disabled={saving}>
          {saving ? '登録中…' : '登録する'}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

function validRow(row: ScoreRow) {
  return row && Number.isInteger(row.id) && typeof row.name === 'string' &&
    Number.isFinite(row.cps) && Number.isInteger(row.clicks) &&
    Number.isFinite(Date.parse(row.createdAt)) &&
    (row.rank === undefined || Number.isInteger(row.rank));
}

export const Leaderboard = memo(function Leaderboard({ saved, onChallenge }: {
  saved: Registration | null;
  onChallenge?: () => void;
}) {
  const [scores, setScores] = useState<ScoreRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError(false);
      try {
        const response = await fetch(scoresUrl + '/top?limit=' + LEADERBOARD_LIMIT, {
          cache: 'no-store',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
        });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!Array.isArray(data) || !data.every(validRow)) throw new Error();
        if (!controller.signal.aborted) setScores(data);
      } catch {
        if (!controller.signal.aborted) setError(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [refresh, saved]);

  return (
    <section className="board" id="ranking" aria-labelledby="board-title">
      <div className="heading">
        <h2 id="board-title"><Trophy size={23} />ランキング</h2>
        <span className="limit">{RANKED_DURATION_MS / 1000}秒 ・ 上位{LEADERBOARD_LIMIT}件</span>
        <button className="refresh" aria-label="ランキングを更新"
          disabled={loading} onClick={() => setRefresh(n => n + 1)}>
          <RefreshCw size={15} className={loading ? 'spin' : ''} />更新
        </button>
      </div>
      {error && <p role="alert">ランキングを取得できませんでした。更新ボタンで再度お試しください。</p>}
      {scores.length ? (
        <table aria-label="ランキング">
          <thead>
            <tr><th>順位</th><th>プレイヤー</th><th>クリック数</th><th>平均CPS</th><th>記録日時</th></tr>
          </thead>
          <tbody>
            {scores.map((row, index) => {
              const rank = row.rank ?? index + 1;
              const mine = saved?.id === row.id;
              const date = (
                <time dateTime={row.createdAt}>{new Date(row.createdAt).toLocaleString('ja-JP', {
                  year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit',
                })}</time>
              );
              return (
                <tr key={row.id} className={mine ? 'mine' : undefined}>
                  <td>{rank}</td>
                  <td>
                    <strong>{row.name}</strong>{mine && <Check size={15} aria-label="今回の記録" />}
                    {date}
                  </td>
                  <td>{row.clicks}回</td>
                  <td>{row.cps.toFixed(2)}</td>
                  <td>{date}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : !error && (
        <p className="empty" role="status">
          {loading ? '読み込み中…' : 'まだ記録がありません。'}
        </p>
      )}
      {onChallenge && (
        <button className="challenge" onClick={onChallenge}>
          ランキングに挑戦 <ArrowUpRight size={17} />
        </button>
      )}
    </section>
  );
});
