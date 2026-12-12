/**
 * Konfigurasi Tunggal & Mesin Query Deterministik — Kesesuaian Perairan untuk Pelabuhan
 * Kawasan Pantai Losari, Makassar (Datum Vertikal: LLWS).
 *
 * SELURUH ambang batas (skenario UKC, bin draft kapal, nama kategori, warna, dan sumber rujukan)
 * disimpan di satu file ini agar peta, popup klik, legenda, dan halaman Sumber Data & Metode
 * selalu sinkron otomatis saat diubah.
 */

import type { SoundingTuple } from "@/lib/batimetri-data";

export type UkcScenarioKey = 10 | 15 | 20;

export const PORT_CHART_DATUM = "LLWS";
export const PORT_CHART_DATUM_FULL = "Lowest Low Water Spring (LLWS)";

export const PORT_SUITABILITY_DISCLAIMER =
  "Kesesuaian awal berdasarkan kedalaman; bukan untuk navigasi dan bukan pengganti kajian teknis (lebar alur, gelombang, arus, sedimentasi, olah gerak kapal)";

export interface UkcScenarioConfig {
  pct: UkcScenarioKey;
  factor: number; // 1 + pct / 100
  label: string;
  shortLabel: string;
  condition: string;
  source: string;
}

export const UKC_SCENARIOS: Record<UkcScenarioKey, UkcScenarioConfig> = {
  10: {
    pct: 10,
    factor: 1.1,
    label: "10% — Optimistis (Perairan Terlindung)",
    shortLabel: "10% (Optimistis)",
    condition: "Perairan tenang / kolam terlindung dengan pengaruh gelombang minimal",
    source:
      "Permenhub PM 129/2016 (jo. PM 40/2021) — batas minimum operasional UKC 10% sarat kapal [verifikasi pasal lengkap]; PIANC Report 121 (2014)",
  },
  15: {
    pct: 15,
    factor: 1.15,
    label: "15% — Standar (Default)",
    shortLabel: "15% (Standar)",
    condition: "Pendekatan pelabuhan pesisir semi-terlindung dengan dinamika sedang",
    source:
      "PIANC Report 121 (2014), Harbour Approach Channels Design Guidelines & praktik umum pelabuhan internasional",
  },
  20: {
    pct: 20,
    factor: 1.2,
    label: "20% — Konservatif (Perairan Terbuka)",
    shortLabel: "20% (Konservatif)",
    condition: "Perairan relatif terbuka dengan pengaruh gelombang/alun dan squat lebih besar",
    source:
      "PIANC Report 121 (2014), Harbour Approach Channels Design Guidelines (perairan terbuka / berombak)",
  },
};

export const UKC_SCENARIO_LIST: UkcScenarioConfig[] = [
  UKC_SCENARIOS[10],
  UKC_SCENARIOS[15],
  UKC_SCENARIOS[20],
];

export type PortZoneId = "kering" | "sangat_dangkal" | "dangkal" | "sedang" | "cukup_dalam";

export interface PortSuitabilityClass {
  id: PortZoneId;
  order: number;
  category: string;
  shortCategory: string;
  /** Rentang draft kapal maksimum (meter) yang dilayani kelas ini; null untuk area kering/darat */
  minDraftM: number | null;
  maxDraftM: number | null;
  draftRangeLabel: string;
  color: string;
  rgba: [number, number, number, number];
  /** Indikatif jenis kapal (semua jenis kapal sesuai kedalaman aktual Pantai Losari) */
  shipExamples: string;
  /** Informasi GT hanya sebagai deskriptor tambahan (BUKAN dasar klasifikasi) */
  gtInfo: string;
  gtSourceNote: string;
  recommendation: string;
}

/**
 * Kelas kesesuaian berdasarkan RENTANG DRAFT kapal (terkalibrasi ke kedalaman aktual
 * survei Pantai Losari 0,00 – 4,17 m LLWS).
 * Aturan deterministik: Kedalaman tersedia (LLWS) >= Draft maks. × (1 + UKC).
 */
export const PORT_SUITABILITY_CLASSES: PortSuitabilityClass[] = [
  {
    id: "kering",
    order: 0,
    category: "Tidak Sesuai / Area Kering",
    shortCategory: "Kering / Darat",
    minDraftM: null,
    maxDraftM: null,
    draftRangeLabel: "Kedalaman ≤ 0 m LLWS",
    color: "#cbd5e1",
    rgba: [203, 213, 225, 220],
    shipExamples: "Tidak layak operasi kapal saat surut rendah (area darat / pasang surut kering)",
    gtInfo: "—",
    gtSourceNote: "Batas fisik elevasi ≥ 0 m di atas LLWS",
    recommendation: "Hindari untuk sandar/operasi kapal pada kondisi surut rendah LLWS.",
  },
  {
    id: "sangat_dangkal",
    order: 1,
    category: "Perairan Sangat Dangkal",
    shortCategory: "Sangat Dangkal",
    minDraftM: 0,
    maxDraftM: 1.0,
    draftRangeLabel: "Draft < 1,0 m",
    color: "#fca5a5",
    rgba: [252, 165, 165, 225],
    shipExamples: "Perahu wisata tradisional, sampan, perahu nelayan kecil dangkal",
    gtInfo: "± < 5 GT (indikatif, belum bersumber)",
    gtSourceNote: "Indikatif, belum bersumber — klasifikasi tetap berbasis draft + UKC",
    recommendation: "Hanya sesuai untuk perahu sangat kecil ber-draft < 1,0 m.",
  },
  {
    id: "dangkal",
    order: 2,
    category: "Perairan Dangkal",
    shortCategory: "Dangkal",
    minDraftM: 1.0,
    maxDraftM: 2.0,
    draftRangeLabel: "Draft 1,0 – 2,0 m",
    color: "#fcd34d",
    rgba: [252, 211, 77, 225],
    shipExamples: "Speedboat wisata, perahu penyeberangan pulau (rute Lae-Lae), kapal nelayan kecil",
    gtInfo: "± 5 – 30 GT (indikatif, belum bersumber)",
    gtSourceNote: "Indikatif, belum bersumber — klasifikasi tetap berbasis draft + UKC",
    recommendation: "Sesuai untuk kapal wisata cepat, penyeberangan pulau lokal, dan kapal nelayan kecil.",
  },
  {
    id: "sedang",
    order: 3,
    category: "Perairan Sedang",
    shortCategory: "Sedang",
    minDraftM: 2.0,
    maxDraftM: 3.0,
    draftRangeLabel: "Draft 2,0 – 3,0 m",
    color: "#60a5fa",
    rgba: [96, 165, 250, 228],
    shipExamples: "Kapal penumpang pesisir, ferry kecil, kapal nelayan menengah, kapal wisata besar",
    gtInfo: "± 30 – 300 GT (indikatif, belum bersumber)",
    gtSourceNote: "Indikatif, belum bersumber — klasifikasi tetap berbasis draft + UKC",
    recommendation: "Sesuai untuk kapal penumpang pesisir, ferry kecil, dan armada perikanan menengah.",
  },
  {
    id: "cukup_dalam",
    order: 4,
    category: "Perairan Cukup Dalam (Lokal)",
    shortCategory: "Cukup Dalam",
    minDraftM: 3.0,
    maxDraftM: 3.6,
    draftRangeLabel: "Draft ≥ 3,0 m (hingga ~3,6 m)",
    color: "#10b981",
    rgba: [16, 185, 129, 232],
    shipExamples: "Kapal kargo pesisir kecil (feeder lokal), ferry/kapal penumpang lokal berukuran sedang",
    gtInfo: "± 300 – 1.000 GT (indikatif, belum bersumber; data maks. 4,17 m LLWS)",
    gtSourceNote: "Indikatif, belum bersumber — klasifikasi tetap berbasis draft + UKC",
    recommendation:
      "Zona terdalam di area survei Losari; mendukung kapal pesisir/kargo lokal sesuai batas draft tersedia.",
  },
];

/** Kedalaman minimum yang disyaratkan (m) untuk suatu draft dan skenario UKC (%). */
export function requiredDepthM(draftM: number, ukcPct: UkcScenarioKey): number {
  const factor = UKC_SCENARIOS[ukcPct].factor;
  return Number((draftM * factor).toFixed(2));
}

/** Draft maksimum (m) yang masih aman pada kedalaman tertentu (LLWS) untuk skenario UKC. */
export function maxServableDraftM(depthLlwsM: number, ukcPct: UkcScenarioKey): number {
  if (!Number.isFinite(depthLlwsM) || depthLlwsM <= 0) return 0;
  const factor = UKC_SCENARIOS[ukcPct].factor;
  return Number((depthLlwsM / factor).toFixed(2));
}

/** Mengembalikan ambang kedalaman minimum (LLWS) tiap kelas pada skenario UKC tertentu. */
export function classMinDepthForUkc(cls: PortSuitabilityClass, ukcPct: UkcScenarioKey): number {
  if (cls.minDraftM === null) return -Infinity;
  if (cls.minDraftM === 0) return 0.001;
  return requiredDepthM(cls.minDraftM, ukcPct);
}

/** Mengembalikan label rentang kedalaman (m LLWS) tiap kelas untuk legenda dinamis per skenario UKC. */
export function classDepthRangeLabel(cls: PortSuitabilityClass, ukcPct: UkcScenarioKey): string {
  if (cls.id === "kering") return "≤ 0,00 m";
  const lo = cls.minDraftM === 0 ? 0 : requiredDepthM(cls.minDraftM ?? 0, ukcPct);
  if (cls.id === "cukup_dalam") {
    return `≥ ${lo.toFixed(2).replace(".", ",")} m`;
  }
  const hi = requiredDepthM(cls.maxDraftM ?? 0, ukcPct);
  return `${lo.toFixed(2).replace(".", ",")} – ${hi.toFixed(2).replace(".", ",")} m`;
}

/** Klasifikasi deterministik satu nilai kedalaman (m LLWS) pada skenario UKC terpilih. */
export function classifyPortDepth(depthLlwsM: number, ukcPct: UkcScenarioKey): {
  zone: PortSuitabilityClass;
  servedClasses: PortSuitabilityClass[];
  maxDraftM: number;
  minRequiredDepthForClassM: number;
} {
  if (!Number.isFinite(depthLlwsM) || depthLlwsM <= 0) {
    return {
      zone: PORT_SUITABILITY_CLASSES[0],
      servedClasses: [],
      maxDraftM: 0,
      minRequiredDepthForClassM: 0,
    };
  }

  const maxDraft = maxServableDraftM(depthLlwsM, ukcPct);
  const waterClasses = PORT_SUITABILITY_CLASSES.slice(1); // sangat_dangkal .. cukup_dalam
  let chosen = waterClasses[0];
  const served: PortSuitabilityClass[] = [];

  for (const cls of waterClasses) {
    const minReq = cls.minDraftM === 0 ? 0.001 : requiredDepthM(cls.minDraftM ?? 0, ukcPct);
    if (depthLlwsM >= minReq) {
      chosen = cls;
      served.push(cls);
    }
  }

  const minReqForChosen =
    chosen.minDraftM && chosen.minDraftM > 0
      ? requiredDepthM(chosen.minDraftM, ukcPct)
      : requiredDepthM(0.5, ukcPct);

  return {
    zone: chosen,
    servedClasses: served,
    maxDraftM: maxDraft,
    minRequiredDepthForClassM: minReqForChosen,
  };
}

/* ---------------- Data Grid & Query Klik ---------------- */

export interface PortSuitabilityScenarioStats {
  ukcPct: UkcScenarioKey;
  overlayUrl: string;
  classes: {
    id: PortZoneId;
    pixels1m: number;
    areaHa: number;
    pct: number;
  }[];
}

export interface PortSuitabilityGridData {
  generatedAt: string;
  datum: string;
  datumFull: string;
  disclaimer: string;
  bounds: [[number, number], [number, number]]; // [[minLat, minLon], [maxLat, maxLon]]
  gridWidth: number;
  gridHeight: number;
  cellSizeM: number;
  totalValidAreaHa: number;
  /** Kedalaman positif (m LLWS) per sel grid, null bila NoData/daratan di luar DEM */
  depths: (number | null)[];
  scenarios: Record<"10" | "15" | "20", PortSuitabilityScenarioStats>;
}

export interface PortClickQueryResult {
  status: "water" | "drying" | "no_data" | "outside_coverage";
  lat: number;
  lon: number;
  ukcPct: UkcScenarioKey;
  depthLlwsM: number | null;
  zone: PortSuitabilityClass | null;
  servedClasses: PortSuitabilityClass[];
  maxDraftM: number;
  minRequiredDepthM: number;
  nearestSounding: {
    distanceM: number;
    depthLlwsM: number;
    qcLabel: "QC = OK" | "QC = CHECK";
    confidence: "Sangat Tinggi" | "Tinggi" | "Sedang" | "Rendah";
  } | null;
  message: string;
  disclaimer: string;
}

function findNearestSounding(
  lat: number,
  lon: number,
  soundings: SoundingTuple[],
): PortClickQueryResult["nearestSounding"] {
  if (!soundings || soundings.length === 0) return null;
  let bestDist = Infinity;
  let bestPt: SoundingTuple | null = null;
  for (let i = 0; i < soundings.length; i++) {
    const pt = soundings[i];
    const dy = (pt[0] - lat) * 110574;
    const dx = (pt[1] - lon) * 110900;
    const d = Math.hypot(dx, dy);
    if (d < bestDist) {
      bestDist = d;
      bestPt = pt;
    }
  }
  if (!bestPt) return null;
  const distRounded = Number(bestDist.toFixed(1));
  const confidence: "Sangat Tinggi" | "Tinggi" | "Sedang" | "Rendah" =
    distRounded <= 5
      ? "Sangat Tinggi"
      : distRounded <= 15
        ? "Tinggi"
        : distRounded <= 30
          ? "Sedang"
          : "Rendah";
  return {
    distanceM: distRounded,
    depthLlwsM: bestPt[2],
    qcLabel: bestPt[5] === 0 ? "QC = CHECK" : "QC = OK",
    confidence,
  };
}

/** Query klik interaktif pada peta Kesesuaian Pelabuhan & Peta Interaktif. */
export function queryPortSuitabilityAtPoint(
  lat: number,
  lon: number,
  grid: PortSuitabilityGridData | null,
  soundings: SoundingTuple[],
  ukcPct: UkcScenarioKey,
): PortClickQueryResult {
  if (!grid) {
    return {
      status: "no_data",
      lat,
      lon,
      ukcPct,
      depthLlwsM: null,
      zone: null,
      servedClasses: [],
      maxDraftM: 0,
      minRequiredDepthM: 0,
      nearestSounding: null,
      message: "Data grid kesesuaian pelabuhan sedang dimuat.",
      disclaimer: PORT_SUITABILITY_DISCLAIMER,
    };
  }

  const [[minLat, minLon], [maxLat, maxLon]] = grid.bounds;
  if (lat < minLat || lat > maxLat || lon < minLon || lon > maxLon) {
    const nearest = findNearestSounding(lat, lon, soundings);
    return {
      status: "outside_coverage",
      lat,
      lon,
      ukcPct,
      depthLlwsM: null,
      zone: null,
      servedClasses: [],
      maxDraftM: 0,
      minRequiredDepthM: 0,
      nearestSounding: nearest,
      message:
        "Titik berada di luar cakupan survei batimetri USV/DEM (area survei aktual 365 × 360 m di depan Anjungan Pantai Losari). Tidak ada data kedalaman di lokasi ini.",
      disclaimer: PORT_SUITABILITY_DISCLAIMER,
    };
  }

  const gx = Math.min(
    grid.gridWidth - 1,
    Math.max(0, Math.floor(((lon - minLon) / (maxLon - minLon)) * grid.gridWidth)),
  );
  const gy = Math.min(
    grid.gridHeight - 1,
    Math.max(0, Math.floor(((maxLat - lat) / (maxLat - minLat)) * grid.gridHeight)),
  );
  const depth = grid.depths[gy * grid.gridWidth + gx];
  const nearest = findNearestSounding(lat, lon, soundings);

  if (depth === null || depth === undefined || !Number.isFinite(depth)) {
    return {
      status: "no_data",
      lat,
      lon,
      ukcPct,
      depthLlwsM: null,
      zone: null,
      servedClasses: [],
      maxDraftM: 0,
      minRequiredDepthM: 0,
      nearestSounding: nearest,
      message:
        "Tidak ada nilai kedalaman pada piksel ini (area daratan, struktur tepi pantai, atau di luar sapuan DEM).",
      disclaimer: PORT_SUITABILITY_DISCLAIMER,
    };
  }

  if (depth <= 0) {
    return {
      status: "drying",
      lat,
      lon,
      ukcPct,
      depthLlwsM: depth,
      zone: PORT_SUITABILITY_CLASSES[0],
      servedClasses: [],
      maxDraftM: 0,
      minRequiredDepthM: 0,
      nearestSounding: nearest,
      message: `Area daratan / pasang surut kering (+${Math.abs(depth).toFixed(2)} m di atas ${PORT_CHART_DATUM}). Tidak layak untuk operasi kapal pada kondisi surut rendah.`,
      disclaimer: PORT_SUITABILITY_DISCLAIMER,
    };
  }

  const classified = classifyPortDepth(depth, ukcPct);
  return {
    status: "water",
    lat,
    lon,
    ukcPct,
    depthLlwsM: depth,
    zone: classified.zone,
    servedClasses: classified.servedClasses,
    maxDraftM: classified.maxDraftM,
    minRequiredDepthM: classified.minRequiredDepthForClassM,
    nearestSounding: nearest,
    message: `Kedalaman ${depth.toFixed(2)} m (${PORT_CHART_DATUM}) mendukung kapal hingga draft maks. ${classified.maxDraftM.toFixed(2)} m pada skenario UKC ${ukcPct}%.`,
    disclaimer: PORT_SUITABILITY_DISCLAIMER,
  };
}

/* ---------------- Cache Fetcher Runtime ---------------- */

let suitabilityPromise: Promise<PortSuitabilityGridData> | null = null;

export function fetchPortSuitabilityData(): Promise<PortSuitabilityGridData> {
  if (!suitabilityPromise) {
    suitabilityPromise = fetch("/data/batimetri/suitability_grid.json").then((res) => {
      if (!res.ok) throw new Error(`Gagal memuat data kesesuaian pelabuhan (${res.status})`);
      return res.json() as Promise<PortSuitabilityGridData>;
    });
  }
  return suitabilityPromise;
}
