import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureSeeded } from "@/lib/db-seed";
import { requireAdmin } from "@/lib/admin-auth";

export const runtime = "nodejs";

/** Ringkasan Dashboard Admin — wajib sesi Admin (mengandung laporan warga & metrik internal). */
export async function GET(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;

  try {
    await ensureSeeded();
    const [
      datasetTotal,
      datasetPublic,
      datasetNeedCheck,
      attractionTotal,
      attractionActive,
      reports,
      educationTotal,
      educationPublished,
      actions,
    ] = await Promise.all([
      db.spatialDataset.count(),
      db.spatialDataset.count({ where: { visiblePublic: true } }),
      db.spatialDataset.count({ where: { validationStatus: { not: "Tervalidasi" } } }),
      db.tourismAttraction.count(),
      db.tourismAttraction.count({ where: { active: true } }),
      db.citizenReport.findMany({ orderBy: { createdAt: "desc" } }),
      db.educationContent.count(),
      db.educationContent.count({ where: { published: true } }),
      db.mitigationAction.findMany({ orderBy: { createdAt: "desc" } }),
    ]);

    const reportCounts = {
      total: reports.length,
      diterima: reports.filter((r) => r.status === "diterima").length,
      diproses: reports.filter((r) => r.status === "diproses").length,
      selesai: reports.filter((r) => r.status === "selesai").length,
    };

    const actionCounts = {
      total: actions.length,
      berjalan: actions.filter((a) => a.status === "Berjalan").length,
      selesai: actions.filter((a) => a.status === "Selesai").length,
      avgProgress:
        actions.length > 0
          ? Math.round(actions.reduce((s, a) => s + a.progress, 0) / actions.length)
          : 0,
    };

    return NextResponse.json(
      {
        datasets: { total: datasetTotal, visiblePublic: datasetPublic, needCheck: datasetNeedCheck },
        attractions: { total: attractionTotal, active: attractionActive },
        reports: reportCounts,
        recentReports: reports.slice(0, 6),
        education: { total: educationTotal, published: educationPublished },
        actions: actionCounts,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Gagal memuat ringkasan dashboard." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
