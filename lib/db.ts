import Database from "better-sqlite3";

let db: Database.Database;

if (!db) {
  db = new Database("db.sqlite");
  db.pragma("journal_mode = WAL");

  // 最初の起動時にテーブルがなければ作成
  db.prepare(`
    CREATE TABLE IF NOT EXISTS scores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      cps REAL NOT NULL,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `).run();
}

export default db;