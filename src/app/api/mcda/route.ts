import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-auth";
import {
  PEMANFAATAN,
  CRITERIA_LABEL,
  getRenormalizedCritWeights,
  scoreDepthByApprovedClass,
  type CriterionId,
  type RealBathyCell,
} from "@/lib/analysis-engine";
import { runMcdaSensitivityTs } from "@/lib/mcda-ts";
import bundledBathySummary from "../../../../public/data/batimetri/bathy_summary.json";

export const runtime = "nodejs";
export const maxDuration = 30;

const MAX_MCDA_BODY_BYTES = 8 * 1024; // 8 KB

const mcdaRequestSchema = z.object({
  configId: z.enum(["pariwisata", "mitigasi-bencana"]).default("pariwisata"),
  kedalamanMin: z.number().finite().min(0.2).max(5).optional(),
  nIter: z.coerce.number().int().min(500).max(5000).default(2000),
  sigma: z.coerce.number().finite().min(0.5).max(15).default(4.0),
  seed: z.coerce.number().int().min(1).max(2147483647).default(42),
});

const CRIT_IDS: CriterionId[] = [
  "kedalaman",
  "kemiringan",
  "gelombang",
  "arus",
  "angin",
  "ekosistem",
  "jarakPantai",
  "jarakPelabuhan",
  "aksesJalan",
  "risikoBencana",
  "perubahanGarisPantai",
  "kesesuaianZona",
];

const REAL_INDICATORS: CriterionId[] = ["kedalaman", "kemiringan"];
const SIMULATED_INDICATORS: CriterionId[] = CRIT_IDS.filter((c) => !REAL_INDICATORS.includes(c));

function loadRealBathyCells(): RealBathyCell[] {
  try {
    const p = path.join(process.cwd(), "public", "data", "batimetri", "bathy_summary.json");
    const parsed = JSON.parse(fs.readFileSync(p, "utf8")) as { indicatorCells?: RealBathyCell[] };
    if (Array.isArray(parsed.indicatorCells) && parsed.indicatorCells.length > 0) {
      return parsed.indicatorCells;
    }
  } catch {}
  return ((bundledBathySummary as unknown as { indicatorCells?: RealBathyCell[] }).indicatorCells ?? []);
}

const bell = (v: number, lo: number, hi: number, ramp: number) => {
  if (v >= lo && v <= hi) return 100;
  if (v < lo) return Math.max(0, 100 - ((lo - v) / ramp) * 100);
  return Math.max(0, 100 - ((v - hi) / ramp) * 100);
};

const rampDown = (v: number, ideal: number, zeroAt: number) =>
  v <= ideal ? 100 : Math.max(0, 100 - ((v - ideal) / (zeroAt - ideal)) * 100);

/**
 * Endpoint Analisis Sensitivitas MCDA Monte Carlo — wajib sesi Admin (401 bila belum login).
 * Berjalan murni di Node.js/TypeScript (`src/lib/mcda-ts.ts`) tanpa dependensi `python3`
 * agar kompatibel penuh di serverless Vercel Hobby.
 */
export async function POST(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;

  try {
    const rawBody = await req.text();
    if (Buffer.byteLength(rawBody, "utf8") > MAX_MCDA_BODY_BYTES) {
      return NextResponse.json(
        { error: "Ukuran payload permintaan melebihi batas (maks. 8 KB)." },
        { status: 413, headers: { "Cache-Control": "no-store" } },
      );
    }

    let jsonBody: unknown = {};
    if (rawBody.trim()) {
      try {
        jsonBody = JSON.parse(rawBody);
      } catch {
        return NextResponse.json(
          { error: "Format JSON permintaan MCDA tidak valid." },
          { status: 400, headers: { "Cache-Control": "no-store" } },
        );
      }
    }

    const parsed = mcdaRequestSchema.safeParse(jsonBody);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? "Parameter analisis MCDA tidak valid.";
      return NextResponse.json(
        { error: msg },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }

    const { configId, nIter, sigma, seed } = parsed.data;
    const mode = configId;
    const kedalamanMin = parsed.data.kedalamanMin ?? (mode === "pariwisata" ? 1.5 : 0.5);

    const cfg = PEMANFAATAN.find((p) => p.id === configId) ?? PEMANFAATAN[0];
    const cells = loadRealBathyCells();
    if (cells.length === 0) {
      return NextResponse.json(
        { error: "Data batimetri nyata (bathy_summary.json) belum tersedia." },
        { status: 500, headers: { "Cache-Control": "no-store" } },
      );
    }

    const { critWeights } = getRenormalizedCritWeights(cfg);
    const weights = CRIT_IDS.map((c) => critWeights[c] ?? 0);
    const thr = cfg.threshold ?? { s1: 78, s2: 62, s3: 47 };

    // Bangun matriks skor kriteria pada 389 sel batimetri NYATA Kawasan Pantai Losari
    const rows: number[][] = [];
    const jsScores: number[] = [];
    const latlons: [number, number][] = [];

    for (const c of cells) {
      const baseDepthScore = scoreDepthByApprovedClass(c.depth, mode);
      const minFactor = c.depth < kedalamanMin * 0.6 ? 25 : c.depth < kedalamanMin ? 65 : 100;
      const sKedalaman = Math.round(0.75 * baseDepthScore + 0.25 * minFactor);
      const sKemiringan = mode === "pariwisata" ? rampDown(c.slope, 3, 12) : rampDown(c.slope, 2, 10);

      const distCoastKm = Math.max(0.02, (119.406 - c.lon) * 110.9);
      const distPierKm = Math.hypot((c.lat - -5.1376) * 110.57, (c.lon - 119.4044) * 110.9);
      const exposure = Math.max(0.2, Math.min(0.9, distCoastKm / 0.45));

      const feats = [
        sKedalaman,
        sKemiringan,
        mode === "pariwisata" ? Math.max(40, 92 - exposure * 32) : Math.min(95, 50 + exposure * 45),
        mode === "pariwisata" ? 78 : 68,
        mode === "pariwisata" ? Math.max(50, 88 - exposure * 22) : Math.min(92, 55 + exposure * 35),
        mode === "pariwisata" ? (c.depth >= 1 && c.depth <= 3.5 ? 76 : 58) : 65,
        bell(distCoastKm, 0.05, 0.35, 0.4),
        bell(distPierKm, 0.05, 0.5, 0.6),
        rampDown(distPierKm, 0.3, 1.5),
        mode === "pariwisata"
          ? Math.max(45, 86 - (c.depth < 1 ? 26 : exposure * 18))
          : Math.min(96, (c.depth < 1.5 ? 88 : 66) + exposure * 12),
        mode === "pariwisata" ? (c.depth < 1 ? 52 : 78) : c.depth < 1.5 ? 90 : 62,
        85,
      ].map((v) => Math.max(0, Math.min(100, v)));

      let total = 0;
      for (let k = 0; k < CRIT_IDS.length; k++) total += feats[k] * weights[k];
      rows.push(feats);
      jsScores.push(Math.max(0, Math.min(100, total)));
      latlons.push([Number(c.lat.toFixed(5)), Number(c.lon.toFixed(5))]);
    }

    const result = runMcdaSensitivityTs({
      critIds: CRIT_IDS,
      critLabels: CRITERIA_LABEL,
      weights,
      X: rows,
      jsScores,
      threshold: thr,
      nIter,
      sigma,
      seed,
      latlons,
      realIndicators: REAL_INDICATORS,
      simulatedIndicators: SIMULATED_INDICATORS,
    });

    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json(
      { error: "Gagal menjalankan analisis sensitivitas MCDA." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
