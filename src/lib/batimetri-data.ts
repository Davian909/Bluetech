/**
 * Loader runtime (fetch + cache) dan utilitas bersama untuk layer Batimetri Nyata
 * Kawasan Pantai Losari (seluruh 8.909 titik USV + DEM Apache Makassar, datum LLWS).
 */

export interface BathyDepthClass {
  id: string;
  label: string;
  color: string;
  scoreWisata: number;
  scoreMitigasi: number;
  excelPoints: number;
  excelPct: number;
  demPixels1m: number;
  demPct: number;
}

export interface BathyContourLabel {
  lat: number;
  lon: number;
  depth: number;
  text: string;
  isIndex: boolean;
}

export interface BathyChartPlace {
  name: string;
  lat: number;
  lon: number;
  size: "lg" | "md" | "sm";
  source: string;
}

export interface BathySummaryData {
  generatedAt: string;
  title: string;
  datum: string;
  datumFull: string;
  disclaimer: string;
  studyAreaBounds: [[number, number], [number, number]];
  surveyBounds: [[number, number], [number, number]];
  surveyCenter: [number, number];
  surveySpanMeters: [number, number];
  surveyAreaHa: number;
  sources: {
    excel: {
      file: string;
      sheet: string;
      column: string;
      totalRows: number;
      usedPoints?: number;
      usedQcOk: number;
      includedQcCheck?: number;
      excludedQcCheck: number;
      crsSource: string;
      depthMinM: number;
      depthMedianM: number;
      depthMeanM: number;
      depthMaxM: number;
    };
    tiff: {
      file: string;
      format: string;
      crsSource: string;
      validPixels1m: number;
      depthMinM: number;
      depthMeanM: number;
      depthMaxM: number;
    };
    crossCheck: {
      sampledPoints: number;
      maeM: number | null;
      rmseM: number | null;
    };
  };
  assets: {
    shadingUrl: string;
    contoursUrl: string;
    soundingsUrl: string;
    landMask: {
      url: string;
      bounds: [[number, number], [number, number]];
      bytes: number;
      px: [number, number];
    } | null;
  };
  contourIntervalM: number;
  indexContourIntervalM: number;
  contourLevels: number[];
  contourLabels: BathyContourLabel[];
  depthClasses: BathyDepthClass[];
  indicatorSummary: {
    validGridCells: number;
    meanDepthM: number;
    meanSlopeDeg: number;
    maxSlopeDeg: number;
    avgScoreWisata: number;
    avgScoreMitigasi: number;
  };
  chartPlaces: BathyChartPlace[];
}

/** Format kompak per titik sounding: [lat, lon, depthLlws, tiffDepthOrNull, rawDepth, qcOkFlag?] */
export type SoundingTuple = [number, number, number, number | null, number, number?];

export interface SoundingsLodData {
  datum: string;
  sourceExcel: string;
  qcFilter: string;
  totalValidPoints: number;
  qcOkCount?: number;
  qcCheckCount?: number;
  bounds: [[number, number], [number, number]];
  levels: {
    z15: SoundingTuple[];
    z16: SoundingTuple[];
    z17: SoundingTuple[];
    z18: SoundingTuple[];
  };
  allPoints?: SoundingTuple[];
}

export interface BathymetryControlState {
  enabled: boolean;
  showShading: boolean;
  showContours: boolean;
  showSoundings: boolean;
  opacity: number;
}

export const DEFAULT_BATHY_STATE: BathymetryControlState = {
  enabled: true,
  showShading: true,
  showContours: true,
  showSoundings: true,
  opacity: 0.85,
};

const cache = new Map<string, Promise<unknown>>();

function fetchCached<T>(url: string): Promise<T> {
  let req = cache.get(url);
  if (!req) {
    req = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`Gagal memuat ${url} (${r.status})`);
      return r.json();
    });
    cache.set(url, req);
  }
  return req as Promise<T>;
}

export const fetchBathySummary = () =>
  fetchCached<BathySummaryData>("/data/batimetri/bathy_summary.json");

export const fetchBathyContours = () =>
  fetchCached<GeoJSON.FeatureCollection>("/data/batimetri/bathy_contours.geojson");

export const fetchBathySoundings = () =>
  fetchCached<SoundingsLodData>("/data/batimetri/soundings_lod.json");

/* ---------------- Format koordinat desimal & DMS ---------------- */

export function fmtDecimalChart(lat: number, lon: number): string {
  const ns = lat < 0 ? "S" : "N";
  const ew = lon < 0 ? "W" : "E";
  return `${Math.abs(lat).toFixed(5)}° ${ns}, ${Math.abs(lon).toFixed(5)}° ${ew}`;
}

export function fmtDmsSingle(v: number, isLat: boolean): string {
  const hemi = isLat ? (v < 0 ? "S" : "N") : v < 0 ? "W" : "E";
  const totalSec = Math.round(Math.abs(v) * 3600);
  const d = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${d}°${String(m).padStart(2, "0")}′${String(s).padStart(2, "0")}″${hemi}`;
}

export function fmtDmsPairChart(lat: number, lon: number): string {
  return `${fmtDmsSingle(lat, true)} · ${fmtDmsSingle(lon, false)}`;
}

export function depthZoneLabel(depthM: number): string {
  if (depthM < 0) return "Di atas LLWS (Area Kering saat Surut)";
  if (depthM < 1) return "Perairan Sangat Dangkal (0–1 m)";
  if (depthM < 2) return "Perairan Dangkal (1–2 m)";
  if (depthM < 3) return "Perairan Dangkal Menengah (2–3 m)";
  if (depthM < 4) return "Perairan Menengah (3–4 m)";
  return "Perairan Relatif Dalam (> 4 m)";
}
