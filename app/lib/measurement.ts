export type Run = {
  phase: 'idle' | 'countdown' | 'running' | 'finished';
  startsAt: number;
  durationMs: number | null;
  now: number;
  clicks: number;
  recent: number[];
};

export const idle: Run = {
  phase: 'idle',
  startsAt: 0,
  durationMs: null,
  now: 0,
  clicks: 0,
  recent: [],
};

type Action =
  | { type: 'start'; now: number; delaySec: number; durationMs: number | null; firstClick: boolean }
  | { type: 'tick' | 'click' | 'stop'; now: number }
  | { type: 'reset' };

export function measure(run: Run, action: Action): Run {
  if (action.type === 'reset') return idle;
  const { now } = action;

  if (action.type === 'start') {
    const firstClick = action.firstClick && action.delaySec === 0;
    return {
      phase: action.delaySec ? 'countdown' : 'running',
      startsAt: now + action.delaySec * 1000,
      durationMs: action.durationMs,
      now,
      clicks: firstClick ? 1 : 0,
      recent: firstClick ? [now] : [],
    };
  }

  if (run.phase === 'idle' || run.phase === 'finished') return run;
  if (now < run.startsAt) return { ...run, now };

  // タイマーの更新が遅れても、受付期間は [開始時刻, 終了時刻) に固定する。
  const end = run.durationMs === null ? Infinity : run.startsAt + run.durationMs;
  if (now >= end || (run.durationMs === null && action.type === 'stop')) {
    return { ...run, phase: 'finished', now: Math.min(now, end), recent: [] };
  }

  const recent = run.recent.filter(time => time > now - 1000);
  const clicked = action.type === 'click';
  if (clicked) recent.push(now);
  return { ...run, phase: 'running', now, recent, clicks: run.clicks + Number(clicked) };
}

export function averageCps(run: Run) {
  const elapsed = run.now - run.startsAt;
  return elapsed > 0 ? run.clicks * 1000 / elapsed : 0;
}
