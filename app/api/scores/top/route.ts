// app/api/scores/top/route.ts
import { NextResponse } from "next/server";
import { sql } from "@/lib/neon";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {

    const { searchParams } = new URL(req.url);
    const limit = Math.max(1, Math.min(100, Number(searchParams.get("limit")) || 15));

    const rows = await sql/* sql */`
      SELECT id, name, cps, created_at
      FROM scores
      ORDER BY cps DESC, id ASC
      LIMIT ${limit}
    `;

    const res = NextResponse.json(rows);
    res.headers.set("Cache-Control", "no-store");
    return res;
  } catch (err: any) {
    console.error("[GET /api/scores/top] error:", err);
    return NextResponse.json(
      { error: "Server error", detail: String(err?.message ?? err) },
      { status: 500 }
    );
  }
}