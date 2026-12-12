import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-auth";

export const runtime = "nodejs";

const patchReportSchema = z.object({
  reporterName: z.string().trim().min(1).max(80).optional(),
  category: z.string().trim().min(1).max(80).optional(),
  location: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().min(1).max(1500).optional(),
  status: z.enum(["diterima", "diproses", "selesai"]).optional(),
  adminNote: z.string().trim().max(1000).nullable().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const denied = requireAdmin(req);
  if (denied) return denied;

  try {
    const { id } = await context.params;
    const parsed = patchReportSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Data pembaruan laporan tidak valid." },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }

    const data: Record<string, unknown> = {};
    if (parsed.data.reporterName !== undefined) data.reporterName = parsed.data.reporterName;
    if (parsed.data.category !== undefined) data.category = parsed.data.category;
    if (parsed.data.location !== undefined) data.location = parsed.data.location;
    if (parsed.data.description !== undefined) data.description = parsed.data.description;
    if (parsed.data.status !== undefined) data.status = parsed.data.status;
    if (parsed.data.adminNote !== undefined) {
      data.adminNote = parsed.data.adminNote ? parsed.data.adminNote : null;
    }

    const item = await db.citizenReport.update({ where: { id }, data });
    return NextResponse.json({ item }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json(
      { error: "Gagal memperbarui laporan warga." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const denied = requireAdmin(req);
  if (denied) return denied;

  try {
    const { id } = await context.params;
    await db.citizenReport.delete({ where: { id } });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json(
      { error: "Gagal menghapus laporan warga." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
