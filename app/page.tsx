'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

type Mode = 'practice' | 'casual' | 'ranked';
type Phase = 'setup' | 'prestart' | 'countdown' | 'running' | 'finished';

type ScoreRow = {
  id: number;
  name: string;
  cps: number;         // 平均CPS（= totalClicks / durationSec）
  clicks: number;
  durationMs: number;
  createdAt: string;   // ISO
};

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

export default function Page() {
  const [mode, setMode] = useState<Mode>('practice');

  // ---- 共通状態 ----
  const [phase, setPhase] = useState<Phase>('setup');
  const [running, setRunning] = useState(false);

  const [countdown, setCountdown] = useState<number>(0); // 秒（丸め表示）
  const [remainingMs, setRemainingMs] = useState<number>(0);

  const [clicks, setClicks] = useState(0);
  const clickTimesRef = useRef<number[]>([]); // ms timestamps for last 1s
  const [cps, setCps] = useState(0);

  // ---- Casual設定 ----
  const [casualDurationSec, setCasualDurationSec] = useState<number>(10);
  const [casualCdSec, setCasualCdSec] = useState<number>(3);

  // ---- Ranked固定 ----
  const RANKED_DURATION_SEC = 10;
  const RANKED_CD_SEC = 3;

  // ---- Leaderboard ----
  const [lb, setLb] = useState<ScoreRow[]>([]);
  const [name, setName] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const nowMs = () => performance.now();

  // CPS更新：10ms毎
  useEffect(() => {
    const t = setInterval(() => {
      const now = nowMs();
      const arr = clickTimesRef.current;
      // 直近1秒を維持
      while (arr.length && arr[0] < now - 1000) arr.shift();
      setCps(arr.length);
    }, 10);
    return () => clearInterval(t);
  }, []);

  // 残り時間タイマー
  const endTimeRef = useRef<number | null>(null);
  const cdEndRef = useRef<number | null>(null);

 useEffect(() => {
  if (phase !== 'countdown') return;
  const tick = () => {
    const now = performance.now();
    const leftMs = Math.max(0, (cdEndRef.current ?? now) - now);
    setCountdown(Math.ceil(leftMs / 1000));
    if (leftMs <= 0) {
      startRunInternal();
    }
  };
  const id = setInterval(tick, 50);
  return () => clearInterval(id);
}, [phase]);

      // 測定中
useEffect(() => {
  if (phase !== 'running') return;
  const tick = () => {
    if (!endTimeRef.current) return;
    const now = performance.now();
    const leftMs = Math.max(0, endTimeRef.current - now);
    setRemainingMs(leftMs);
    if (leftMs <= 0) {
      finishRun();
    }
  };
  const id = setInterval(tick, 50);
  return () => clearInterval(id);
}, [phase]);

  // モード切替時は初期化
  const resetAll = useCallback(() => {
    setPhase(mode === 'ranked' ? 'prestart' : 'setup');
    setRunning(false);
    setCountdown(0);
    setRemainingMs(0);
    setClicks(0);
    clickTimesRef.current = [];
    setErrorMsg('');
  }, [mode]);

  useEffect(() => {
    resetAll();
  }, [mode, resetAll]);

  // Rankedは事前にLB表示
  useEffect(() => {
    if (mode === 'ranked') {
      fetch(`${API_BASE}/api/scores/top?limit=15`)
        .then(r => r.json())
        .then(setLb)
        .catch(() => setLb([]));
    }
  }, [mode]);

  // 計測の内部開始
  const startRunInternal = () => {
    setPhase('running');
    setRunning(true);
    setClicks(0);
    clickTimesRef.current = [];

    const durationSec =
      mode === 'practice'
        ? Number.POSITIVE_INFINITY
        : mode === 'casual'
          ? Math.max(1, Math.floor(casualDurationSec))
          : RANKED_DURATION_SEC;

    endTimeRef.current = Number.isFinite(durationSec)
      ? nowMs() + durationSec * 1000
      : null;

    if (!Number.isFinite(durationSec)) {
      setRemainingMs(Number.POSITIVE_INFINITY);
    }
  };

  // 計測の外部開始（カウントダウン含む）
  const startRun = () => {
    setErrorMsg('');

    const cdSec =
      mode === 'practice'
        ? 0
        : mode === 'casual'
          ? Math.max(0, Math.floor(casualCdSec))
          : RANKED_CD_SEC;

    if (cdSec > 0) {
      setPhase('countdown');
      cdEndRef.current = nowMs() + cdSec * 1000;
      setCountdown(cdSec);
    } else {
      startRunInternal();
    }
  };

  const finishRun = () => {
    setRunning(false);
    setPhase('finished');
    endTimeRef.current = null;

    // Ranked終了時は即座にLB再取得（登録前の一覧更新）
    if (mode === 'ranked') {
      fetch(`${API_BASE}/api/scores/top?limit=15`)
        .then(r => r.json())
        .then(setLb)
        .catch(() => {});
    }
  };

  const retry = () => resetAll();

  const handlePointerDown = (e: React.PointerEvent) => {
    // 測定中のみカウント
    if (!running || phase !== 'running') return;
    e.preventDefault();
    e.stopPropagation();

    setClicks(prev => prev + 1);
    const t = nowMs();
    clickTimesRef.current.push(t);
    // 1秒窓を維持
    const arr = clickTimesRef.current;
    while (arr.length && arr[0] < t - 1000) arr.shift();
  };

  const avgCps = useMemo(() => {
    const durSec =
      phase === 'finished'
        ? (
            mode === 'practice'
              ? (Number.isFinite(remainingMs) ? 0 : 0) // practiceは∞なので平均はtotal/実計測時間にしたいが、ここでは表示時に計算
              : mode === 'casual'
                ? Math.max(1, Math.floor(casualDurationSec))
                : RANKED_DURATION_SEC
          )
        : (remainingMs && Number.isFinite(remainingMs))
            ? ((endTimeRef.current ? (endTimeRef.current - (endTimeRef.current - remainingMs)) : 0) / 1000)
            : 0;
    if (mode === 'practice') {
      // practiceは実計測時間から算出
      // 残り無限なので clicks / 経過時間 を算出する
      // 経過時間は「開始時刻＝（endTime不在のため）running開始時に基準がない」→簡易に近似: クリック配列最初の時刻から最後まで
      const arr = clickTimesRef.current;
      if (phase !== 'finished' || arr.length < 2) return 0;
      const elapsed = (arr[arr.length - 1] - arr[0]) / 1000;
      return elapsed > 0 ? +(clicks / elapsed).toFixed(2) : 0;
    }
    const duration = (mode === 'casual') ? Math.max(1, Math.floor(casualDurationSec))
                     : (mode === 'ranked') ? RANKED_DURATION_SEC
                     : 0;
    return duration > 0 ? +(clicks / duration).toFixed(2) : 0;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, clicks, remainingMs, mode, casualDurationSec]);

  const remainingLabel = useMemo(() => {
    if (mode === 'practice') return '—';
    if (!Number.isFinite(remainingMs)) return '—';
    const sec = Math.max(0, Math.ceil(remainingMs / 1000));
    return `${sec}s`;
  }, [remainingMs, mode]);

  const canStart =
    phase === 'setup' || phase === 'prestart' || phase === 'finished';

  const showLb = mode === 'ranked' && (phase === 'prestart' || phase === 'finished');

  const onSaveScore = async () => {
    if (!name || name.trim().length < 1) {
      setErrorMsg('名前を入力してください');
      return;
    }
    setSaving(true);
    setErrorMsg('');
    try {
      const res = await fetch(`${API_BASE}/api/scores`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim().slice(0, 20),
          cps: avgCps,
          clicks,
          durationMs: RANKED_DURATION_SEC * 1000
        })
      });
      if (!res.ok) {
        throw new Error(`保存に失敗しました (${res.status})`);
      }
      setName('');
      // 保存後にLB更新
      const list = await fetch(`${API_BASE}/api/scores/top?limit=15`).then(r => r.json());
      setLb(list);
    } catch (e: any) {
      setErrorMsg(e.message ?? '保存に失敗しました');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="container" onContextMenu={e => e.preventDefault()}>
      <header className="header">
        <div className="brand">CPS測定アプリ</div>
        <div className="modes" role="tablist" aria-label="モード">
          {(['practice','casual','ranked'] as Mode[]).map(m => (
            <button
              key={m}
              role="tab"
              aria-selected={mode === m}
              aria-pressed={mode === m}
              className="modeBtn"
              onClick={() => setMode(m)}
              title={m}
            >
              {m === 'practice' && '練習'}
              {m === 'casual' && 'フリープレイ'}
              {m === 'ranked' && 'ランキング'}
            </button>
          ))}
        </div>
      </header>

      <main className="layout">
        {/* 左：ステータス */}
        <section className="panel">
          <div className="sectionTitle">ステータス</div>
          <div className="statBox" aria-live="polite">
            <div className="label">残り秒数</div>
            <div className="statValue">{remainingLabel}</div>
          </div>
          <div className="statBox" aria-live="polite">
            <div className="label">CPS</div>
            <div className="statValue">{cps}</div>
          </div>
          <div className="statBox">
            <div className="label">合計クリック数</div>
            <div className="statValue">{clicks}</div>
          </div>

          {phase === 'finished' && (
            <div className="statBox">
              <div className="label">結果</div>
              <div className="resultRow">
                <span className="badge">計測時間</span>
                <strong>
                  {mode === 'practice' ? '—' :
                   mode === 'casual' ? `${Math.max(1, Math.floor(casualDurationSec))}s` :
                   `${RANKED_DURATION_SEC}s`}
                </strong>
              </div>
              <div className="resultRow">
                <span className="badge">平均CPS</span>
                <strong>{avgCps}</strong>
              </div>
            </div>
          )}
        </section>

        {/* 中央：クリック領域（常に同じ位置・サイズ） */}
        <section className="panel">
          <div className="sectionTitle">クリック領域</div>
          <div className="clickWrap">
            {/* カウントダウン表示 */}
            {phase === 'countdown' && (
              <div className="countOverlay">{countdown}</div>
            )}
            <div
              className={`clickArea ${phase === 'running' ? '' : 'disabled'}`}
              role="button"
              aria-label="クリック領域"
              tabIndex={0}
              onPointerDown={handlePointerDown}
            >
              {phase === 'running' ? 'Click!' : '準備完了'}
            </div>
            <div className="note">※ 測定中のみカウントされます</div>
          </div>
        </section>

        {/* 右：コントロール＆RankedはLB */}
        <section className="panel controls">
          <div className="sectionTitle">コントロール</div>

          {mode === 'casual' && (phase === 'setup' || phase === 'finished') && (
            <>
              <label className="label">計測時間（秒）</label>
              <input
                className="input"
                type="number"
                min={1}
                max={600}
                value={casualDurationSec}
                onChange={e => setCasualDurationSec(parseInt(e.target.value || '1', 10))}
              />
              <label className="label">カウントダウン（秒）</label>
              <input
                className="input"
                type="number"
                min={0}
                max={10}
                value={casualCdSec}
                onChange={e => setCasualCdSec(parseInt(e.target.value || '0', 10))}
              />
            </>
          )}

          <div style={{height:8}} />

          <div className="row">
            <button className="btn primary" disabled={!canStart} onClick={startRun}>
              {phase === 'finished' ? 'もう一度' : '開始'}
            </button>
            <button className="btn danger" onClick={retry}>リトライ</button>
          </div>

          {showLb && (
            <>
              <div style={{height:12}} />
              <div className="sectionTitle">リーダーボード</div>
              <table className="leaderboard" aria-label="リーダーボード">
                <thead>
                  <tr><th>#</th><th>名前</th><th>CPS</th><th>クリック</th><th>日時</th></tr>
                </thead>
                <tbody>
                  {lb.map((r, i) => (
                    <tr key={r.id}>
                      <td>{i+1}</td>
                      <td>{r.name}</td>
                      <td>{r.cps.toFixed(2)}</td>
                      <td>{r.clicks}</td>
                      <td>{new Date(r.createdAt).toLocaleString()}</td>
                    </tr>
                  ))}
                  {lb.length === 0 && (
                    <tr><td colSpan={5}>記録がありません</td></tr>
                  )}
                </tbody>
              </table>

              {phase === 'finished' && (
                <>
                  <div style={{height:12}} />
                  <div className="sectionTitle">結果の登録</div>
                  <label className="label">名前（20文字まで）</label>
                  <input
                    className="input"
                    value={name}
                    onChange={e=>setName(e.target.value)}
                    maxLength={20}
                    placeholder="例: 名無し"
                  />
                  <div style={{height:8}} />
                  <button className="btn accent" disabled={saving} onClick={onSaveScore}>
                    {saving ? '保存中…' : 'リーダーボードに登録'}
                  </button>
                  {errorMsg && <div className="note" style={{color:'salmon'}}>{errorMsg}</div>}
                </>
              )}
            </>
          )}

          {mode === 'ranked' && phase === 'prestart' && (
            <div className="note">※ Rankedは計測時間60秒 / カウントダウン3秒で固定です</div>
          )}
        </section>
      </main>
    </div>
  );
}
