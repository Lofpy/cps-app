import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, test } from 'node:test';
import { POST } from '../app/api/scores/route.ts';
import { GET } from '../app/api/scores/top/route.ts';
import { LEADERBOARD_LIMIT, RANKED_DURATION_MS } from '../app/lib/scores.ts';

const endpoint = 'http://localhost/api/scores';

beforeEach(t => {
  const dir = mkdtempSync(join(tmpdir(), 'cps-test-'));
  const previous = process.env.CPS_DB_PATH;
  process.env.CPS_DB_PATH = join(dir, 'scores.sqlite');
  t.after(() => {
    if (previous === undefined) delete process.env.CPS_DB_PATH;
    else process.env.CPS_DB_PATH = previous;
    rmSync(dir, { recursive: true, force: true });
  });
});

function submit(overrides) {
  const score = {
    runId: randomUUID(), name: 'テスト', clicks: 75, durationMs: RANKED_DURATION_MS,
    ...overrides,
  };
  return POST(new Request(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(score),
  }));
}

function leaderboard(query = '') {
  return GET(new Request(endpoint + '/top' + query));
}

test('scores persist across requests and CPS is computed by the server', async () => {
  assert.deepEqual(await leaderboard().json(), []);
  const response = await submit({ name: '  ゲスト  ', cps: 999, rank: 42 });
  assert.equal(response.status, 201);
  const saved = await response.json();
  assert.equal(saved.name, 'ゲスト');
  assert.equal(saved.cps, 7.5);
  assert.equal(saved.rank, 1);
  assert.ok(Number.isFinite(Date.parse(saved.createdAt)));
  assert.ok(!('runId' in saved));
  assert.deepEqual(await leaderboard().json(), [saved]);
});

test('ties share a rank in insertion order, and the next rank skips tied places', async () => {
  await submit({ name: 'A', clicks: 90 });
  await submit({ name: 'B', clicks: 40 });
  await submit({ name: 'C', clicks: 90 });
  const saved = await submit({ name: 'D', clicks: 50 });
  assert.equal((await saved.json()).rank, 3);
  const scores = await leaderboard('?limit=3').json();
  assert.deepEqual(scores.map(s => [s.name, s.rank]), [['A', 1], ['C', 1], ['D', 3]]);
});

test('a run can be retried but cannot be submitted twice or changed', async () => {
  const runId = randomUUID();
  const saved = await submit({ runId });
  const retry = await submit({ runId: runId.toUpperCase() });
  assert.equal(retry.status, 200);
  assert.deepEqual(await retry.json(), await saved.json());
  assert.equal((await submit({ runId, clicks: 99 })).status, 409);
  assert.equal((await submit({ runId, name: '別名' })).status, 409);
  assert.equal((await leaderboard().json()).length, 1);
});

test('default leaderboard is bounded and invalid limits are rejected', async () => {
  for (let clicks = 1; clicks <= LEADERBOARD_LIMIT + 1; clicks++) {
    assert.equal((await submit({ clicks })).status, 201);
  }
  const scores = await leaderboard().json();
  assert.equal(scores.length, LEADERBOARD_LIMIT);
  assert.equal(scores.at(-1).clicks, 2);
  for (const limit of ['0', '-1', '1.5', 'bad', LEADERBOARD_LIMIT + 1]) {
    assert.equal(leaderboard('?limit=' + limit).status, 400);
  }
});

test('invalid input never creates a score', async () => {
  for (const body of [
    { name: '   ' }, { name: 'a'.repeat(21) }, { name: 'A\nB' }, { name: 123 },
    { name: '\u200b' }, { name: '\ud800' },
    { clicks: -1 }, { clicks: 0 }, { clicks: 1.5 }, { clicks: '5' }, { clicks: 1001 },
    { durationMs: 1 }, { runId: '' }, { runId: 'invalid' },
  ]) {
    const response = await submit(body);
    assert.equal(response.status, 400);
    assert.ok((await response.json()).error);
  }
  const malformed = new Request(endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{',
  });
  assert.equal((await POST(malformed)).status, 400);
  assert.equal((await POST(new Request(endpoint, { method: 'POST' }))).status, 415);
  assert.deepEqual(await leaderboard().json(), []);
});
