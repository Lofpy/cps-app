'use client';

import { memo, useCallback, useEffect, useReducer, useState } from 'react';
import { CheckCircle2, Play, RotateCcw, Square } from 'lucide-react';
import { Masthead } from './masthead';
import { Leaderboard, ScoreForm, type Registration } from './leaderboard';
import { averageCps, idle, measure } from './lib/measurement';
import { RANKED_COUNTDOWN_SEC, RANKED_DURATION_MS } from './lib/scores';

const modes = [
  { id: 'practice', label: '練習' },
  { id: 'casual', label: 'フリープレイ' },
  { id: 'ranked', label: 'ランキング' },
] as const;
type Mode = typeof modes[number]['id'];

const gaugeMax = 20;

const Gauge = memo(function Gauge({ cps }: { cps: number }) {
  return (
    <div className="gauge" aria-hidden="true">
      {Array.from({ length: gaugeMax * 2 + 1 }, (_, index) => (
        <i key={index} data-label={index % 10 === 0 ? index / 2 : undefined}
          className={index / 2 < cps ? 'lit' : undefined} />
      ))}
    </div>
  );
});

export default function Page() {
  const [mode, setMode] = useState<Mode>('practice');
  const [seconds, setSeconds] = useState('10');
  const [delay, setDelay] = useState('3');
  const [run, dispatch] = useReducer(measure, idle);
  const [saved, setSaved] = useState<Registration | null>(null);
  const [saving, setSaving] = useState(false);

  const practice = mode === 'practice';
  const ranked = mode === 'ranked';
  const running = run.phase === 'running';
  const counting = run.phase === 'countdown';
  const finished = run.phase === 'finished';
  const active = running || counting;

  const durationMs = practice ? null : ranked ? RANKED_DURATION_MS : Number(seconds) * 1000;
  const delaySec = practice ? 0 : ranked ? RANKED_COUNTDOWN_SEC : Number(delay);
  const valid = mode !== 'casual' || (
    Number.isInteger(Number(seconds)) && Number(seconds) >= 1 && Number(seconds) <= 600 &&
    delay !== '' && Number.isInteger(delaySec) && delaySec >= 0 && delaySec <= 10
  );

  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => dispatch({ type: 'tick', now: performance.now() }), 40);
    return () => clearInterval(timer);
  }, [active]);

  function reset() {
    dispatch({ type: 'reset' });
    setSaved(null);
  }

  const challenge = useCallback(() => {
    reset();
    setMode('ranked');
    window.scrollTo({ top: 0 });
  }, []);

  function changeMode(next: Mode) {
    if (mode !== next && !saving) {
      reset();
      setMode(next);
    }
  }

  function start(firstClick = false) {
    if (!valid || active || saving) return;
    setSaved(null);
    dispatch({ type: 'start', now: performance.now(), durationMs, delaySec, firstClick });
  }

  function hit() {
    if (run.phase === 'idle') start(true);
    else dispatch({ type: 'click', now: performance.now() });
  }

  const elapsed = Math.max(0, run.now - run.startsAt);
  const time = practice ? elapsed : (run.durationMs ?? durationMs ?? 0) - elapsed;
  const average = averageCps(run).toFixed(2);

  const currentCps = finished ? average : run.recent.length.toFixed(1);

  return (
    <>
      <Masthead />
      <main className="wrap">
        <section className="game" aria-label="クリック速度測定">
          <div className="toolbar">
            <div className="modes" role="group" aria-label="モード">
              {modes.map(({ id, label }) => (
                <button key={id} aria-pressed={mode === id} disabled={saving} onClick={() => changeMode(id)}>
                  {label}
                </button>
              ))}
            </div>
            {mode === 'casual' && (
              <div className="settings">
                <label>計測
                  <input type="number" disabled={active} min="1" max="600" value={seconds}
                    onChange={e => setSeconds(e.target.value)} required />秒
                </label>
                <label>カウントダウン
                  <input type="number" disabled={active} min="0" max="10" value={delay}
                    onChange={e => setDelay(e.target.value)} required />秒
                </label>
                {!valid && <p role="alert">計測時間は1〜600秒、カウントダウンは0〜10秒の整数を入力してください。</p>}
              </div>
            )}
          </div>
          <div className={`arena ${run.phase}`}>
            {finished ? (
              <div className="result">
                <h2>計測終了</h2>
                <strong>{average} <span>CPS</span></strong>
                <p>{(elapsed / 1000).toFixed(2)}秒間で {run.clicks} クリック</p>
                {ranked && (saved ? (
                  <p className="success" role="status">
                    <CheckCircle2 size={19} />登録しました{saved.rank && `（登録時の順位は${saved.rank}位）`}
                  </p>
                ) : (
                  <ScoreForm clicks={run.clicks} onSaved={setSaved} saving={saving} setSaving={setSaving} />
                ))}
              </div>
            ) : (
              <button className="clickArea" aria-label="クリック領域" disabled={!valid}
                onContextMenu={event => event.preventDefault()}
                onPointerDown={event => {
                  if (event.button === 0 && event.isPrimary) hit();
                }}
                onKeyDown={event => { if (event.repeat) event.preventDefault(); }}
                onClick={event => { if (event.detail === 0) hit(); }}>
                {counting ? (
                  <strong className="countdown" aria-live="polite">{Math.ceil((run.startsAt - run.now) / 1000)}</strong>
                ) : running ? (
                  <>
                    <strong className="counter">{run.clicks}</strong>
                    <span className="hint">ここを連打！</span>
                  </>
                ) : (
                  <>
                    <span className="sprinter" aria-hidden="true" />
                    <strong>クリックして開始</strong>
                    <span className="hint">{practice ? '時間制限なし・好きなタイミングで停止' :
                      valid ? `${(durationMs ?? 0) / 1000}秒間の計測・カウントダウン${delaySec}秒` : '設定を確認してください'}</span>
                  </>
                )}
              </button>
            )}
            {active && run.durationMs !== null && (
              <div className="progress" style={{ transform: `scaleX(${1 - elapsed / run.durationMs})` }} />
            )}
          </div>

          <div className="instruments">
            <dl className="stats">
              <div className="speed">
                <dt>{finished ? '平均CPS' : '現在のCPS'}</dt>
                <dd>
                  {currentCps}<span>CPS</span>
                  <Gauge cps={Number(currentCps)} />
                </dd>
              </div>
              <div className="reading">
                <dt>合計クリック数</dt>
                <dd>{run.clicks}<span>回</span></dd>
              </div>
              <div className="reading">
                <dt>{practice ? '経過時間' : '残り時間'}</dt>
                <dd>{valid || finished ? (time / 1000).toFixed(1) : '—'}<span>秒</span></dd>
              </div>
            </dl>
            <div className="controls">
              {practice && running ? (
                <button className="primary" onClick={() => dispatch({ type: 'stop', now: performance.now() })}>
                  <Square size={16} fill="currentColor" />停止
                </button>
              ) : (
                <button className="primary" disabled={active || !valid || saving} onClick={() => start()}>
                  <Play size={17} fill="currentColor" />
                  {counting ? 'カウントダウン中' : running ? '計測中' : finished ? 'もう一度' : '開始'}
                </button>
              )}
              <button className="secondary" disabled={saving || run.phase === 'idle'} onClick={reset}>
                <RotateCcw size={18} />リセット
              </button>
            </div>
          </div>
        </section>
        <Leaderboard saved={saved} onChallenge={ranked ? undefined : challenge} />
      </main>
    </>
  );
}
