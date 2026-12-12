import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureSeeded } from "@/lib/db-seed";
import { isAdminRequest, requireAdmin } from "@/lib/admin-auth";

export const runtime = "nodejs";

function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 48) || `dataset_${Date.now()}`
  );
}

export async function GET(req: NextRequest) {
  try {
    await ensureSeeded();
    const isAdmin = isAdminRequest(req);
    const onlyPublic = !isAdmin || req.nextUrl.searchParams.get("public") === "1";
    const items = await db.spatialDataset.findMany({
      where: onlyPublic ? { visiblePublic: true } : undefined,
      orderBy: [{ dataType: "asc" }, { createdAt: "asc" }],
    });
    return NextResponse.json({ items });
  } catch {
    return NextResponse.json(
      { error: "Gagal memuat katalog dataset." },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;

  try {
    await ensureSeeded();
    const body = await req.json();
    const name = String(body?.name ?? "").trim().slice(0, 140);
    if (!name) {
      return NextResponse.json({ error: "Nama dataset wajib diisi." }, { status: 400 });
    }

    const baseSlug = slugify(body?.slug ? String(body.slug) : name);
    const exists = await db.spatialDataset.findUnique({ where: { slug: baseSlug } });
    const slug = exists ? `${baseSlug}_${Date.now().toString().slice(-4)}` : baseSlug;

    const item = await db.spatialDataset.create({
      data: {
        slug,
        name,
        category: String(body?.category ?? "Kebencanaan").trim().slice(0, 80),
        dataType: String(body?.dataType ?? "Raster").trim().slice(0, 40),
        format: String(body?.format ?? "GeoTIFF").trim().slice(0, 40),
        source: String(body?.source ?? "inaRISK / BIG / OSM / BMKG").trim().slice(0, 140),
        crs: String(body?.crs ?? "EPSG:4326 (WGS 84)").trim().slice(0, 60),
        coverage: String(body?.coverage ?? "Kawasan Pantai Losari").trim().slice(0, 120),
        fileSize: String(body?.fileSize ?? "—").trim().slice(0, 40),
        description: String(body?.description ?? "").trim().slice(0, 1000),
        note: body?.note ? String(body.note).trim().slice(0, 500) : null,
        publicUrl: body?.publicUrl ? String(body.publicUrl).trim().slice(0, 260) : null,
        validationStatus: String(body?.validationStatus ?? "Menunggu").trim().slice(0, 40),
        visiblePublic: body?.visiblePublic !== false,
        defaultOn: Boolean(body?.defaultOn),
      },
    });
    return NextResponse.json({ item }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Gagal menambah dataset baru." },
      { status: 500 },
    );
  }
}
