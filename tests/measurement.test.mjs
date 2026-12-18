import { test } from 'node:test';
import assert from 'node:assert/strict';
import { averageCps, idle, measure } from '../app/lib/measurement.ts';

function start(durationMs, delaySec = 0, firstClick = false) {
  return measure(idle, { type: 'start', now: 0, durationMs, delaySec, firstClick });
}

test('計測開始は含み、終了時刻以降はタイマーが遅れても受け付けない', () => {
  let run = start(10000, 3, true);
  assert.equal(run.phase, 'countdown');
  for (const now of [2999, 3000, 12999, 13000, 13001]) {
    run = measure(run, { type: 'click', now });
  }
  assert.equal(run.clicks, 2);
  assert.equal(run.phase, 'finished');
  assert.equal(averageCps(run), 0.2);
});

test('練習の瞬間CPSは直近1秒、平均CPSは停止までの全時間を使う', () => {
  let run = start(null, 0, true);
  run = measure(run, { type: 'click', now: 25 });
  run = measure(run, { type: 'tick', now: 1000 });
  assert.equal(run.recent.length, 1);
  run = measure(run, { type: 'tick', now: 1025 });
  assert.equal(run.recent.length, 0);
  run = measure(run, { type: 'stop', now: 4000 });
  assert.equal(run.clicks, 2);
  assert.equal(averageCps(run), 0.5);
});

test('タイマーの遅延は計測結果に含めず、再開時は前回のクリックを消す', () => {
  let run = start(2000, 0, true);
  run = measure(run, { type: 'tick', now: 5070 });
  assert.equal(averageCps(run), 0.5);
  run = measure(run, { type: 'start', now: 5100, durationMs: 4000, delaySec: 1, firstClick: false });
  assert.equal(run.clicks, 0);
  assert.equal(averageCps(run), 0);
  run = measure(run, { type: 'reset' });
  assert.equal(measure(run, { type: 'tick', now: 6500 }), idle);
});
