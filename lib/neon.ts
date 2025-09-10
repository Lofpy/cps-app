// lib/neon.ts
import { neon, neonConfig } from "@neondatabase/serverless";

// 同一コールドスタート内での接続再利用（パフォーマンス/接続数に効きます）
neonConfig.fetchConnectionCache = true;

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is not set");
}

// タグ付きテンプレート関数 `sql`
export const sql = neon(process.env.DATABASE_URL);