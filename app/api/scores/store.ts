import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { ScoreRow } from '../../lib/scores.ts';

type Submission = Pick<ScoreRow, 'name' | 'clicks' | 'durationMs'> & { runId: string };

function withDatabase<T>(operation: (db: DatabaseSync) => T): T {
  const file = process.env.CPS_DB_PATH || '.data/scores.sqlite';
  mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  try {
    db.exec(`
      PRAGMA busy_timeout = 2000;
      CREATE TABLE IF NOT EXISTS scores (
        id INTEGER PRIMARY KEY,
        runId TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        clicks INTEGER NOT NULL,
        durationMs INTEGER NOT NULL,
        createdAt TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      ) STRICT;
      CREATE INDEX IF NOT EXISTS scores_by_clicks ON scores (clicks DESC, id ASC);
    `);
    return operation(db);
  } finally {
    db.close();
  }
}

// All ranked runs last the same time. Equal click counts share a rank.
const selectScores = `
  SELECT id, name, clicks, durationMs, createdAt,
         clicks * 1000.0 / durationMs AS cps,
         1 + (SELECT count(*) FROM scores WHERE clicks > s.clicks) AS rank
  FROM scores AS s
`;

export function topScores(limit: number) {
  return withDatabase(db => db.prepare(`
    ${selectScores} ORDER BY clicks DESC, id ASC LIMIT ?
  `).all(limit) as ScoreRow[]);
}

export function saveScore({ runId, name, clicks, durationMs }: Submission) {
  return withDatabase(db => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = db.prepare(`
        INSERT INTO scores (runId, name, clicks, durationMs)
        VALUES (?, ?, ?, ?) ON CONFLICT(runId) DO NOTHING
      `).run(runId, name, clicks, durationMs);
      const score = db.prepare(`${selectScores} WHERE runId = ?`).get(runId) as ScoreRow;
      db.exec('COMMIT');

      // A retry after a lost response may only retrieve the original submission.
      if (score.name !== name || score.clicks !== clicks || score.durationMs !== durationMs) {
        return null;
      }
      return { score, created: result.changes === 1 };
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  });
}
