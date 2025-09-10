// app/api/scores/top/route.ts
import { NextResponse } from "next/server";
import db from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const limit = Math.max(1, Math.min(100, Number(searchParams.get("limit")) || 5));

    const rows = db
      .prepare("SELECT id, name, cps, createdAt FROM scores ORDER BY cps DESC, id ASC LIMIT ?")
      .all(limit);

    const res = NextResponse.json(rows);
    res.headers.set("Cache-Control", "no-store");
    return res;
  } catch (err: any) {
    console.error("[GET /api/score] error:", err);
    return NextResponse.json(
      { error: "Server error", detail: String(err?.message ?? err) },
      { status: 500 }
    );
  }
}