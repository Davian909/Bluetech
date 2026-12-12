import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureSeeded } from "@/lib/db-seed";
import { requireAdmin } from "@/lib/admin-auth";

export const runtime = "nodejs";

/** Pengaturan sistem khusus Admin (mengandung profil pengelola). */
export async function GET(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;

  try {
    await ensureSeeded();
    const rows = await db.appSetting.findMany();
    const settings: Record<string, string> = {};
    for (const r of rows) settings[r.key] = r.value;
    return NextResponse.json({ settings }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json(
      { error: "Gagal memuat pengaturan." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}

export async function PUT(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;

  try {
    await ensureSeeded();
    const body = await req.json();
    const entries = body?.settings && typeof body.settings === "object" ? body.settings : body;
    if (!entries || typeof entries !== "object") {
      return NextResponse.json({ error: "Payload pengaturan tidak valid." }, { status: 400 });
    }

    for (const [key, val] of Object.entries(entries)) {
      if (typeof key !== "string" || !key.trim() || key.length > 64) continue;
      await db.appSetting.upsert({
        where: { key: key.trim() },
        update: { value: String(val ?? "").slice(0, 500) },
        create: { key: key.trim(), value: String(val ?? "").slice(0, 500) },
      });
    }

    const rows = await db.appSetting.findMany();
    const settings: Record<string, string> = {};
    for (const r of rows) settings[r.key] = r.value;
    return NextResponse.json({ settings }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json(
      { error: "Gagal menyimpan pengaturan." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
