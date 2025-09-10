// app/api/scores/route.ts
import { NextResponse } from "next/server";
import { sql } from "@/lib/neon";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {

    const body = await req.json().catch(() => ({}));
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const cps = Number(body?.cps);

    if (!name || !Number.isFinite(cps)) {
      return NextResponse.json(
        { error: "Invalid input: { name: string, cps: number }" },
        { status: 400 }
      );
    }

    const rows = await sql/* sql */`
      INSERT INTO scores (name, cps)
      VALUES (${name.slice(0, 20)}, ${cps})
      RETURNING id
    `;

    return NextResponse.json({ ok: true, id: rows[0].id });
  } catch (err: any) {
    console.error("[POST /api/scores] error:", err);
    return NextResponse.json(
      { error: "Server error", detail: String(err?.message ?? err) },
      { status: 500 }
    );
  }
}