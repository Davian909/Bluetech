import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureSeeded } from "@/lib/db-seed";
import { requireAdmin } from "@/lib/admin-auth";

export const runtime = "nodejs";

/** Program aksi mitigasi internal — khusus Admin. */
export async function GET(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;

  try {
    await ensureSeeded();
    const items = await db.mitigationAction.findMany({
      orderBy: [{ createdAt: "desc" }],
    });
    return NextResponse.json({ items }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json(
      { error: "Gagal memuat program aksi mitigasi." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}

export async function POST(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;

  try {
    await ensureSeeded();
    const body = await req.json();
    const title = String(body?.title ?? "").trim().slice(0, 160);
    const hazardType = String(body?.hazardType ?? "Banjir").trim().slice(0, 80);
    const location = String(body?.location ?? "Kawasan Pantai Losari").trim().slice(0, 120);
    const priority = String(body?.priority ?? "Sedang").trim().slice(0, 40);
    const status = String(body?.status ?? "Direncanakan").trim().slice(0, 40);
    const progress = Math.max(0, Math.min(100, Math.round(Number(body?.progress) || 0)));
    const notes = body?.notes ? String(body.notes).trim().slice(0, 1000) : null;

    if (!title) {
      return NextResponse.json({ error: "Judul program mitigasi wajib diisi." }, { status: 400 });
    }

    const item = await db.mitigationAction.create({
      data: { title, hazardType, location, priority, status, progress, notes },
    });
    return NextResponse.json({ item }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json(
      { error: "Gagal menambah aksi mitigasi." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
