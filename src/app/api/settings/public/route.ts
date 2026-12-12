import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureSeeded } from "@/lib/db-seed";

export const runtime = "nodejs";

const PUBLIC_SETTING_KEYS = ["portDefaultUkc", "portAdminNote"] as const;

/**
 * Mengembalikan HANYA konfigurasi non-pribadi untuk antarmuka publik Kesesuaian Pelabuhan
 * (skenario UKC acuan & catatan evaluasi pengelola). Tidak pernah mengekspos data pribadi/profil Admin.
 */
export async function GET() {
  try {
    await ensureSeeded();
    const rows = await db.appSetting.findMany({
      where: { key: { in: [...PUBLIC_SETTING_KEYS] } },
    });
    const map: Record<string, string> = {};
    for (const r of rows) map[r.key] = r.value;

    const ukcRaw = map.portDefaultUkc;
    const portDefaultUkc = ukcRaw === "10" ? 10 : ukcRaw === "20" ? 20 : 15;
    const portAdminNote = (map.portAdminNote ?? "").trim();

    return NextResponse.json(
      { portDefaultUkc, portAdminNote },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { portDefaultUkc: 15, portAdminNote: "" },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
}
