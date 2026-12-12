import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { ensureSeeded } from "@/lib/db-seed";
import { getClientIp, requireAdmin } from "@/lib/admin-auth";

export const runtime = "nodejs";

const MAX_REPORT_BODY_BYTES = 16 * 1024; // 16 KB
/* Pembatas laju pengiriman laporan per IP (in-memory).
   CATATAN SERVERLESS: di Vercel, memori tiap instance terpisah dan reset saat cold start;
   pembatas ini tetap mencegah spam berulang dalam satu instance hangat. */
const REPORT_WINDOW_MS = 10 * 60 * 1000; // 10 menit
const REPORT_MAX_PER_WINDOW = 5;
const reportRateMap = new Map<string, { count: number; resetAt: number }>();

const createReportSchema = z.object({
  reporterName: z
    .string()
    .trim()
    .min(2, "Nama pelapor minimal 2 karakter.")
    .max(80, "Nama pelapor maksimal 80 karakter."),
  category: z
    .string()
    .trim()
    .min(2, "Jenis kejadian wajib dipilih.")
    .max(80, "Jenis kejadian maksimal 80 karakter.")
    .default("Lainnya"),
  location: z
    .string()
    .trim()
    .min(2, "Lokasi wajib dipilih.")
    .max(120, "Lokasi maksimal 120 karakter.")
    .default("Anjungan Pantai Losari"),
  description: z
    .string()
    .trim()
    .min(10, "Uraian kondisi minimal 10 karakter agar petugas dapat menindaklanjuti.")
    .max(1500, "Uraian kondisi maksimal 1.500 karakter."),
  photoName: z
    .string()
    .trim()
    .max(120, "Nama lampiran foto terlalu panjang.")
    .nullable()
    .optional(),
  /** Field honeypot tersembunyi untuk menjebak bot otomatis (harus kosong). */
  website: z.string().max(200).optional(),
});

function checkReportRateLimit(ip: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = reportRateMap.get(ip);
  if (!entry || now >= entry.resetAt) {
    reportRateMap.set(ip, { count: 1, resetAt: now + REPORT_WINDOW_MS });
    if (reportRateMap.size > 1000) {
      for (const [k, v] of reportRateMap) {
        if (now >= v.resetAt) reportRateMap.delete(k);
      }
    }
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= REPORT_MAX_PER_WINDOW) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }
  entry.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

function sanitizePhotoFilename(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const base = raw.split(/[\\/]/).pop()?.trim() ?? "";
  if (!base) return null;
  return base.replace(/[^\w.\- ()]/g, "_").slice(0, 120);
}

/** Hanya Admin terautentikasi yang boleh membaca seluruh laporan warga (data pribadi pelapor). */
export async function GET(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;

  try {
    await ensureSeeded();
    const items = await db.citizenReport.findMany({
      orderBy: [{ createdAt: "desc" }],
    });
    return NextResponse.json(
      { items },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Gagal memuat daftar laporan warga." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}

/** Endpoint publik bagi warga untuk mengirim laporan kondisi pesisir ke antrean tinjauan Admin. */
export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = checkReportRateLimit(ip);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: `Terlalu banyak pengiriman laporan dari alamat ini. Coba lagi dalam ${Math.ceil(rl.retryAfterSec / 60)} menit.`,
      },
      {
        status: 429,
        headers: {
          "Cache-Control": "no-store",
          "Retry-After": String(rl.retryAfterSec),
        },
      },
    );
  }

  try {
    const rawBody = await req.text();
    if (Buffer.byteLength(rawBody, "utf8") > MAX_REPORT_BODY_BYTES) {
      return NextResponse.json(
        { error: "Ukuran payload laporan melebihi batas (maks. 16 KB)." },
        { status: 413, headers: { "Cache-Control": "no-store" } },
      );
    }

    let jsonBody: unknown;
    try {
      jsonBody = JSON.parse(rawBody);
    } catch {
      return NextResponse.json(
        { error: "Format data laporan tidak valid." },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }

    const parsed = createReportSchema.safeParse(jsonBody);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? "Isian formulir laporan tidak valid.";
      return NextResponse.json(
        { error: msg },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }

    const { reporterName, category, location, description, photoName, website } = parsed.data;

    // Honeypot terisi oleh bot -> tolak diam-diam tanpa menulis ke database
    if (website && website.trim().length > 0) {
      return NextResponse.json(
        {
          item: {
            id: "accepted",
            code: "LP-0000",
            category,
            location,
            status: "diterima",
            createdAt: new Date().toISOString(),
          },
        },
        { status: 201, headers: { "Cache-Control": "no-store" } },
      );
    }

    await ensureSeeded();

    const total = await db.citizenReport.count();
    const code = `LP-${String(201 + total + Math.floor(Math.random() * 9)).padStart(4, "0")}`;
    const exists = await db.citizenReport.findUnique({ where: { code } });
    const finalCode = exists ? `LP-${Date.now().toString().slice(-4)}` : code;

    const created = await db.citizenReport.create({
      data: {
        code: finalCode,
        reporterName,
        category,
        location,
        description,
        photoName: sanitizePhotoFilename(photoName),
        status: "diterima",
      },
    });

    // Kembalikan tanda terima minimal tanpa mengekspos data pribadi/kontak publik
    return NextResponse.json(
      {
        item: {
          id: created.id,
          code: created.code,
          category: created.category,
          location: created.location,
          status: created.status,
          createdAt: created.createdAt,
        },
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Gagal menyimpan laporan warga. Silakan coba beberapa saat lagi." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
