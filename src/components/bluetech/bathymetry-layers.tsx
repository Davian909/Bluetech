"use client";

/**
 * Satu set komponen Batimetri & Peta Laut (Nautical Chart) yang dapat dipakai ulang
 * di seluruh 3 menu peta publik (Peta Interaktif, Zona Potensial Wisata, Mitigasi Bencana)
 * serta Peta Laut Dashboard Admin.
 *
 * Fitur:
 *  - Single-Canvas Soundings Layer yang merender SELURUH 8.909 titik survei USV
 *    (7.113 QC=OK + 1.796 QC=CHECK) sebagai titik jalur pemeruman + label angka kedalaman
 *    adaptif multi-zoom (shoal-biased) dalam satu <canvas> agar tetap ringan & 60 FPS.
 *  - Klik angka atau titik kedalaman -> popup detail (kedalaman m, koordinat desimal & DMS,
 *    datum LLWS, pembanding nilai DEM TIFF, dan status QC).
 *  - Kontur isobath 0,5 m (garis indeks tebal tiap 1,0 m) + label angka kontur.
 *  - Shading kelas kedalaman DEM (PNG ringan EPSG:4326) dengan slider transparansi.
 *  - Elemen Peta Laut lokal Pantai Losari: masker daratan kuning nyata Sentinel-2,
 *    graticule lokal, nama tempat OSM terverifikasi, kompas, blok judul, skala grafis,
 *    dan catatan bawah.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CircleMarker,
  GeoJSON as LeafletGeoJSON,
  ImageOverlay,
  Polyline,
  Tooltip,
  useMap,
} from "react-leaflet";
import L from "leaflet";
import { Crosshair, Waves } from "lucide-react";
import {
  depthZoneLabel,
  fetchBathyContours,
  fetchBathySoundings,
  fetchBathySummary,
  fmtDecimalChart,
  fmtDmsPairChart,
  type BathymetryControlState,
  type BathySummaryData,
  type SoundingsLodData,
  type SoundingTuple,
} from "@/lib/batimetri-data";
import {
  classDepthRangeLabel,
  fetchPortSuitabilityData,
  PORT_CHART_DATUM,
  PORT_SUITABILITY_CLASSES,
  type PortSuitabilityGridData,
  type UkcScenarioKey,
} from "@/lib/kesesuaian-pelabuhan";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";

/* ---------------- 1. Single-Canvas Soundings Layer (Seluruh 8.909 Titik + Multi-LOD) ---------------- */

function depthDotColor(depth: number, isDark: boolean): string {
  if (depth < 0) return isDark ? "#f0d98c" : "#9c7823";
  if (depth < 1) return isDark ? "#6ee7b7" : "#0f766e";
  if (depth < 2) return isDark ? "#38bdf8" : "#0284c7";
  if (depth < 3) return isDark ? "#60a5fa" : "#0369a1";
  if (depth < 4) return isDark ? "#818cf8" : "#1d4ed8";
  return isDark ? "#c084fc" : "#1e3a8a";
}

function BathymetrySoundingsCanvas({
  soundings,
  opacity,
  visible,
  datum,
}: {
  soundings: SoundingsLodData;
  opacity: number;
  visible: boolean;
  datum: string;
}) {
  const map = useMap();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const labelPtsRef = useRef<{ x: number; y: number; pt: SoundingTuple }[]>([]);
  const visibleAllRef = useRef<{ x: number; y: number; pt: SoundingTuple }[]>([]);

  useEffect(() => {
    if (!visible) return;

    const canvas = document.createElement("canvas");
    canvas.className = "leaflet-zoom-animated pointer-events-none";
    canvas.style.position = "absolute";
    canvas.style.top = "0";
    canvas.style.left = "0";
    canvas.style.zIndex = "460";
    canvasRef.current = canvas;

    const pane = map.getPane("overlayPane");
    if (!pane) return;
    pane.appendChild(canvas);

    const allPts = soundings.allPoints && soundings.allPoints.length > 0 ? soundings.allPoints : soundings.levels.z18;

    const pickLabelSource = (z: number): SoundingTuple[] => {
      if (z >= 19) return allPts;
      if (z >= 18) return soundings.levels.z18;
      if (z >= 17) return soundings.levels.z17;
      if (z >= 16) return soundings.levels.z16;
      return soundings.levels.z15;
    };

    const redraw = () => {
      const size = map.getSize();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const topLeft = map.containerPointToLayerPoint([0, 0]);
      L.DomUtil.setPosition(canvas, topLeft);
      canvas.width = Math.max(1, Math.floor(size.x * dpr));
      canvas.height = Math.max(1, Math.floor(size.y * dpr));
      canvas.style.width = `${size.x}px`;
      canvas.style.height = `${size.y}px`;

      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size.x, size.y);

      const zoom = map.getZoom();
      if (zoom < 12) {
        labelPtsRef.current = [];
        visibleAllRef.current = [];
        return;
      }

      const isDark = document.documentElement.classList.contains("dark");

      // Cek cepat apakah area survei masuk viewport
      const mb = map.getBounds();
      const [[sLat, sLon], [nLat, eLon]] = soundings.bounds;
      if (mb.getNorth() < sLat || mb.getSouth() > nLat || mb.getEast() < sLon || mb.getWest() > eLon) {
        labelPtsRef.current = [];
        visibleAllRef.current = [];
        return;
      }

      // 1) Gambar SELURUH 8.909 titik survei USV sebagai titik pemeruman pada satu <canvas>
      const dotR = zoom >= 19 ? 2.6 : zoom >= 18 ? 2.1 : zoom >= 17 ? 1.75 : zoom >= 16 ? 1.45 : 1.15;
      const dotAlpha = Math.max(0.45, Math.min(0.92, opacity));
      const visAll: { x: number; y: number; pt: SoundingTuple }[] = [];

      ctx.globalAlpha = dotAlpha;
      for (let i = 0; i < allPts.length; i++) {
        const pt = allPts[i];
        const cp = map.latLngToContainerPoint([pt[0], pt[1]]);
        if (cp.x < -6 || cp.y < -6 || cp.x > size.x + 6 || cp.y > size.y + 6) continue;
        visAll.push({ x: cp.x, y: cp.y, pt });

        ctx.fillStyle = depthDotColor(pt[2], isDark);
        ctx.beginPath();
        ctx.arc(cp.x, cp.y, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
      visibleAllRef.current = visAll;

      // 2) Gambar label angka kedalaman yang mudah dibaca di atas jalur titik (hindari tumpuk teks)
      if (zoom < 13) {
        labelPtsRef.current = [];
        return;
      }

      const list = pickLabelSource(zoom);
      const fontSize = zoom >= 19 ? 11.5 : zoom >= 18 ? 11 : zoom >= 17 ? 10.5 : zoom >= 16 ? 10 : 9.5;
      const minGapPx = zoom >= 19 ? 20 : zoom >= 18 ? 22 : zoom >= 17 ? 24 : 26;

      ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.globalAlpha = Math.max(0.55, Math.min(1, opacity + 0.12));

      const placed: { x: number; y: number; pt: SoundingTuple }[] = [];
      for (let i = 0; i < list.length; i++) {
        const pt = list[i];
        const cp = map.latLngToContainerPoint([pt[0], pt[1]]);
        if (cp.x < -20 || cp.y < -20 || cp.x > size.x + 20 || cp.y > size.y + 20) continue;

        let overlaps = false;
        for (let j = 0; j < placed.length; j++) {
          const dx = placed[j].x - cp.x;
          const dy = placed[j].y - cp.y;
          if (dx * dx + dy * dy < minGapPx * minGapPx) {
            overlaps = true;
            break;
          }
        }
        if (overlaps) continue;
        placed.push({ x: cp.x, y: cp.y, pt });

        const depth = pt[2];
        const text = depth < 0 ? `+${Math.abs(depth).toFixed(1)}` : depth.toFixed(1);

        ctx.lineWidth = 3.2;
        ctx.strokeStyle = isDark ? "rgba(8, 34, 56, 0.92)" : "rgba(247, 246, 238, 0.96)";
        ctx.strokeText(text, cp.x, cp.y);

        ctx.fillStyle =
          depth < 0
            ? isDark ? "#f0d98c" : "#7a5b1e"
            : isDark ? "#d9f0fc" : "#0c2d45";
        ctx.fillText(text, cp.x, cp.y);
      }
      labelPtsRef.current = placed;
    };

    const handleClick = (e: L.LeafletMouseEvent) => {
      const clickPt = map.latLngToContainerPoint(e.latlng);
      let nearest: { dist: number; pt: SoundingTuple } | null = null;

      // Prioritaskan klik pada angka kedalaman (radius 16 px)
      for (const item of labelPtsRef.current) {
        const d = Math.hypot(item.x - clickPt.x, item.y - clickPt.y);
        if (d <= 16 && (!nearest || d < nearest.dist)) {
          nearest = { dist: d, pt: item.pt };
        }
      }
      // Jika tidak mengenai label angka, cari titik terdekat dari SELURUH 8.909 titik (radius 11 px)
      if (!nearest) {
        for (const item of visibleAllRef.current) {
          const d = Math.hypot(item.x - clickPt.x, item.y - clickPt.y);
          if (d <= 11 && (!nearest || d < nearest.dist)) {
            nearest = { dist: d, pt: item.pt };
          }
        }
      }
      if (!nearest) return;

      const [lat, lon, depthLlws, tiffDepth, rawDepth, qcOkFlag] = nearest.pt;
      const qcLabel = qcOkFlag === 0 ? "QC = CHECK" : "QC = OK";
      const qcColor = qcOkFlag === 0 ? "#b45309" : "#147d67";
      const diff = tiffDepth !== null ? Math.abs(tiffDepth - depthLlws) : null;
      const diffBadge =
        tiffDepth === null
          ? ""
          : diff !== null && diff > 0.15
            ? `<p style="margin:4px 0 0;font-size:10.5px;color:#b45309;background:#fef3c7;padding:3px 6px;border-radius:6px;">Catatan: DEM TIFF mencatat ${tiffDepth.toFixed(2)} m (selisih ${diff.toFixed(2)} m)</p>`
            : `<p style="margin:3px 0 0;font-size:10.5px;color:#147d67;">DEM TIFF: ${tiffDepth.toFixed(2)} m (selaras, selisih ${(diff ?? 0).toFixed(2)} m)</p>`;

      const depthDisplay =
        depthLlws < 0
          ? `Di atas LLWS (+${Math.abs(depthLlws).toFixed(2)} m)`
          : `Kedalaman ${depthLlws.toFixed(2)} m`;

      const html = `
        <div style="font-family:var(--font-sans),sans-serif;line-height:1.4;min-width:215px;">
          <p style="margin:0;font-size:10px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#1686c5;">
            ${depthZoneLabel(depthLlws)}
          </p>
          <p style="margin:3px 0 0;font-size:15px;font-weight:700;color:#072c47;">
            ${depthDisplay}
          </p>
          <p style="margin:2px 0 0;font-size:11px;font-weight:600;color:#0f507a;">
            Datum Vertikal: ${datum} · Kedalaman mentah USV: ${rawDepth.toFixed(2)} m
          </p>
          <div style="margin-top:6px;padding:5px 7px;border-radius:7px;background:#f0f6fa;font-family:monospace;font-size:10.5px;color:#123c59;">
            <div>${fmtDecimalChart(lat, lon)}</div>
            <div>${fmtDmsPairChart(lat, lon)}</div>
          </div>
          ${diffBadge}
          <p style="margin:6px 0 0;font-size:10px;color:#547086;">
            Status titik: <b style="color:${qcColor};">${qcLabel}</b> · Survei USV RTK + Palem · Bukan untuk navigasi
          </p>
        </div>
      `;

      L.popup({ className: "bluetech-depth-popup", maxWidth: 285 })
        .setLatLng([lat, lon])
        .setContent(html)
        .openOn(map);
    };

    redraw();
    map.on("moveend zoomend resize viewreset", redraw);
    map.on("click", handleClick);

    return () => {
      map.off("moveend zoomend resize viewreset", redraw);
      map.off("click", handleClick);
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      canvasRef.current = null;
      labelPtsRef.current = [];
      visibleAllRef.current = [];
    };
  }, [map, soundings, opacity, visible, datum]);

  return null;
}

/* ---------------- 2. Layer Batimetri Gabungan (Shading + Kontur + Soundings) ---------------- */

export function BathymetryMapLayers({
  state,
}: {
  state: BathymetryControlState;
}) {
  const [summary, setSummary] = useState<BathySummaryData | null>(null);
  const [contours, setContours] = useState<GeoJSON.FeatureCollection | null>(null);
  const [soundings, setSoundings] = useState<SoundingsLodData | null>(null);

  useEffect(() => {
    if (!state.enabled) return;
    let active = true;
    Promise.all([fetchBathySummary(), fetchBathyContours(), fetchBathySoundings()])
      .then(([s, c, snd]) => {
        if (!active) return;
        setSummary(s);
        setContours(c);
        setSoundings(snd);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [state.enabled]);

  const contourStyle = useMemo(
    () => (feature?: GeoJSON.Feature): L.PathOptions => {
      const isIndex = Boolean(feature?.properties?.is_index);
      return {
        color: isIndex ? "#215c82" : "#5e97b8",
        weight: isIndex ? 1.85 : 1.05,
        dashArray: isIndex ? undefined : "4 3",
        opacity: Math.max(0.4, Math.min(1, state.opacity)),
        interactive: false,
      };
    },
    [state.opacity],
  );

  if (!state.enabled || !summary) return null;

  return (
    <>
      {/* Shading kedalaman DEM (EPSG:4326) */}
      {state.showShading ? (
        <ImageOverlay
          url={summary.assets.shadingUrl}
          bounds={summary.surveyBounds}
          opacity={state.opacity}
          zIndex={260}
        />
      ) : null}

      {/* Kontur isobath 0,5 m (garis indeks tebal 1,0 m) */}
      {state.showContours && contours ? (
        <LeafletGeoJSON
          key={`bathy-contours-${Math.round(state.opacity * 100)}`}
          data={contours}
          style={contourStyle}
        />
      ) : null}

      {/* Label angka kontur */}
      {state.showContours && summary.contourLabels
        ? summary.contourLabels.map((lbl, idx) => (
            <CircleMarker
              key={`bcl-${idx}-${lbl.text}`}
              center={[lbl.lat, lbl.lon]}
              radius={0.5}
              stroke={false}
              fill={false}
              interactive={false}
            >
              <Tooltip permanent direction="center" offset={[0, 0]} className="nl-contour-label">
                {lbl.text}
              </Tooltip>
            </CircleMarker>
          ))
        : null}

      {/* Single-Canvas Soundings seluruh 8.909 titik USV + label multi-LOD */}
      {state.showSoundings && soundings ? (
        <BathymetrySoundingsCanvas
          soundings={soundings}
          opacity={state.opacity}
          visible={state.showSoundings}
          datum={summary.datum}
        />
      ) : null}
    </>
  );
}

/* ---------------- 3. Latar Peta Laut Lokal (Daratan Sentinel-2 + Graticule + Nama OSM) ---------------- */

const LOSARI_GRAT_LATS = [-5.125, -5.13, -5.135, -5.14, -5.145, -5.15, -5.155, -5.16];
const LOSARI_GRAT_LNGS = [119.385, 119.39, 119.395, 119.4, 119.405, 119.41, 119.415, 119.42];
const GRAT_BOUNDS = { s: -5.166, n: -5.122, w: 119.38, e: 119.423 };

function fmtGratDms(v: number, isLat: boolean): string {
  const hemi = isLat ? "S" : "E";
  const abs = Math.abs(v);
  const d = Math.floor(abs);
  const mf = (abs - d) * 60;
  const m = Math.floor(mf);
  const s = Math.round((mf - m) * 60);
  if (s === 60) return `${d}°${String(m + 1).padStart(2, "0")}′00″${hemi}`;
  return `${d}°${String(m).padStart(2, "0")}′${String(s).padStart(2, "0")}″${hemi}`;
}

export function NauticalChartBackdropLayers() {
  const [summary, setSummary] = useState<BathySummaryData | null>(null);

  useEffect(() => {
    let active = true;
    fetchBathySummary()
      .then((s) => {
        if (active) setSummary(s);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return (
    <>
      {/* Graticule lokal (interval 0,005° ≈ 550 m) */}
      {LOSARI_GRAT_LNGS.map((lng) => (
        <Polyline
          key={`lg-mer-${lng}`}
          positions={[[GRAT_BOUNDS.s, lng], [GRAT_BOUNDS.n, lng]]}
          className="nl-graticule"
          interactive={false}
        />
      ))}
      {LOSARI_GRAT_LATS.map((lat) => (
        <Polyline
          key={`lg-par-${lat}`}
          positions={[[lat, GRAT_BOUNDS.w], [lat, GRAT_BOUNDS.e]]}
          className="nl-graticule"
          interactive={false}
        />
      ))}

      {/* Label tepi graticule */}
      {LOSARI_GRAT_LATS.filter((_, i) => i % 2 === 0).map((lat) => (
        <CircleMarker
          key={`lg-lbl-lat-${lat}`}
          center={[lat, 119.3832]}
          radius={0.5}
          stroke={false}
          fill={false}
          interactive={false}
        >
          <Tooltip permanent direction="center" offset={[0, 0]} className="nl-grat-label">
            {fmtGratDms(lat, true)}
          </Tooltip>
        </CircleMarker>
      ))}
      {LOSARI_GRAT_LNGS.filter((_, i) => i % 2 === 0).map((lng) => (
        <CircleMarker
          key={`lg-lbl-lng-${lng}`}
          center={[-5.1618, lng]}
          radius={0.5}
          stroke={false}
          fill={false}
          interactive={false}
        >
          <Tooltip permanent direction="center" offset={[0, 0]} className="nl-grat-label">
            {fmtGratDms(lng, false)}
          </Tooltip>
        </CircleMarker>
      ))}

      {/* Daratan kuning datar nyata dari Sentinel-2 10 m (Pantai Losari, CPI, Pulau Lae-Lae) */}
      {summary?.assets.landMask ? (
        <ImageOverlay
          url={summary.assets.landMask.url}
          bounds={summary.assets.landMask.bounds}
          opacity={0.96}
          zIndex={180}
        />
      ) : null}

      {/* Label nama tempat nyata (OSM Sulawesi + kawasan studi) */}
      {(summary?.chartPlaces ?? []).map((p) => (
        <CircleMarker
          key={`cp-${p.name}`}
          center={[p.lat, p.lon]}
          radius={0.5}
          stroke={false}
          fill={false}
          interactive={false}
        >
          <Tooltip
            permanent
            direction="center"
            offset={[0, 0]}
            className={
              p.size === "lg"
                ? "nl-place nl-place-lg"
                : p.size === "sm"
                  ? "nl-place nl-place-sm"
                  : "nl-place"
            }
          >
            {p.name}
          </Tooltip>
        </CircleMarker>
      ))}
    </>
  );
}

/* ---------------- 4. Elemen Chrome Peta Laut (Kompas, Blok Judul, Skala Lokal, Catatan) ---------------- */

export function NauticalCompassRose({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 110 110" className={cn("chart-compass size-[68px]", className)} aria-hidden="true">
      <circle cx="55" cy="55" r="38" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="55" cy="55" r="30" fill="none" stroke="currentColor" strokeWidth="0.7" strokeDasharray="2 3" />
      {[0, 90, 180, 270].map((a) => (
        <path key={a} d="M55 17 L59 51 L55 55 L51 51 Z" fill="currentColor" transform={`rotate(${a} 55 55)`} />
      ))}
      {[45, 135, 225, 315].map((a) => (
        <path key={a} d="M55 29 L58 51.5 L55 55 L52 51.5 Z" fill="currentColor" opacity="0.55" transform={`rotate(${a} 55 55)`} />
      ))}
      <circle cx="55" cy="55" r="2.6" fill="currentColor" />
      <text x="55" y="10" textAnchor="middle" fontSize="10" fontFamily="Georgia, serif" fontWeight="700" fill="currentColor">N</text>
      <text x="103" y="58.5" textAnchor="middle" fontSize="8" fontFamily="Georgia, serif" fill="currentColor">E</text>
      <text x="55" y="106" textAnchor="middle" fontSize="8" fontFamily="Georgia, serif" fill="currentColor">S</text>
      <text x="7" y="58.5" textAnchor="middle" fontSize="8" fontFamily="Georgia, serif" fill="currentColor">W</text>
    </svg>
  );
}

export function NauticalChartChromeOverlays({
  showTitleBlock = true,
  titleOffsetLeft = false,
  scaleLabel = "Skala 1 : 5.000 – 1 : 25.000 — kedalaman dalam meter",
}: {
  showTitleBlock?: boolean;
  /** Geser blok judul ke kanan kontrol zoom jika dipakai di dalam LosariMap */
  titleOffsetLeft?: boolean;
  scaleLabel?: string;
}) {
  return (
    <>
      {showTitleBlock ? (
        <div
          className={cn(
            "pointer-events-none absolute top-3 z-[650] hidden rounded-lg border border-[#8a7c4e] bg-white/92 px-3 py-2 shadow-sm sm:block dark:bg-ocean-900/92",
            titleOffsetLeft ? "left-14" : "left-3",
          )}
        >
          <p className="chart-title text-[12px]">PANTAI LOSARI DAN PERAIRAN SEKITARNYA</p>
          <p className="chart-subtitle">PETA LAUT · DATUM VERTIKAL LLWS · BUKAN UNTUK NAVIGASI</p>
          <p className="chart-scaleline">{scaleLabel}</p>
        </div>
      ) : null}

      <div className="pointer-events-none absolute top-3 right-3 z-[650]">
        <NauticalCompassRose />
      </div>

      {/* Skala grafis lokal Pantai Losari (meter) */}
      <div className="chart-scalebar pointer-events-none absolute bottom-10 left-3 z-[650] flex flex-col items-start gap-0.5 sm:bottom-11">
        <div className="bar-label flex items-center text-[9.5px] font-semibold">
          <span className="w-6">0</span>
          <span className="w-6">100</span>
          <span className="w-6">200</span>
          <span className="w-8">400</span>
          <span className="ml-0.5">m</span>
        </div>
        <div className="flex">
          <span className="bar-d h-[4.5px] w-6" />
          <span className="bar-l h-[4.5px] w-6" />
          <span className="bar-d h-[4.5px] w-6" />
          <span className="bar-l h-[4.5px] w-8" />
        </div>
      </div>

      {/* Catatan bawah khas peta laut + atribusi wajib OSM & Sentinel-2 */}
      <div className="pointer-events-none absolute bottom-3 left-1/2 z-[650] hidden -translate-x-1/2 rounded-full border border-cream-300 bg-white/92 px-3 py-1 text-[10.5px] font-medium whitespace-nowrap text-ocean-800 shadow-xs md:block dark:border-border dark:bg-ocean-900/92 dark:text-ocean-100">
        Angka di laut = kedalaman (m) – klik angka untuk detail koordinat · Datum LLWS
      </div>
      <div className="pointer-events-auto absolute right-3 bottom-1 z-[655] rounded bg-white/88 px-1.5 py-0.5 text-[9.5px] text-ocean-800/85 shadow-xs dark:bg-ocean-900/88 dark:text-ocean-200">
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noopener noreferrer"
          className="underline hover:text-primary"
        >
          © OpenStreetMap contributors
        </a>{" "}
        · Sentinel-2 / Copernicus · PT. Indonav Tech
      </div>
    </>
  );
}

/* ---------------- 5. Overlay & Legenda Kesesuaian Pelabuhan (Shared) ---------------- */

export function PortSuitabilityOverlayLayer({
  enabled,
  ukcPct,
  opacity,
}: {
  enabled: boolean;
  ukcPct: UkcScenarioKey;
  opacity: number;
}) {
  const [grid, setGrid] = useState<PortSuitabilityGridData | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    fetchPortSuitabilityData()
      .then((g) => {
        if (active) setGrid(g);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [enabled]);

  if (!enabled || !grid) return null;
  const sc = grid.scenarios[String(ukcPct) as "10" | "15" | "20"];
  if (!sc) return null;

  return (
    <ImageOverlay
      key={`port-suit-${ukcPct}`}
      url={sc.overlayUrl}
      bounds={grid.bounds}
      opacity={opacity}
      zIndex={265}
    />
  );
}

export function PortSuitabilityLegendSection({
  ukcPct,
  compact = false,
  dividerTop = false,
}: {
  ukcPct: UkcScenarioKey;
  compact?: boolean;
  dividerTop?: boolean;
}) {
  return (
    <div className={cn(dividerTop && "mt-2 border-t border-border/70 pt-2")}>
      <div className="flex items-center justify-between gap-1.5">
        <p className="text-[10px] font-bold tracking-wide text-muted-foreground uppercase">
          Kesesuaian Pelabuhan (UKC {ukcPct}% · {PORT_CHART_DATUM})
        </p>
        <span className="rounded-full border border-ocean-500/30 bg-ocean-500/12 px-1.5 py-0.5 text-[9px] font-semibold text-ocean-700 dark:text-ocean-200">
          Olahan
        </span>
      </div>
      <div className={cn("mt-1.5 flex flex-col", compact ? "gap-1 text-[10.5px]" : "gap-1.5 text-[11px]")}>
        {PORT_SUITABILITY_CLASSES.map((cls) => (
          <span key={cls.id} className="flex items-center justify-between gap-2 text-foreground">
            <span className="flex items-center gap-1.5">
              <span
                className="h-2.5 w-3.5 shrink-0 rounded-[3px] border border-black/15"
                style={{ backgroundColor: cls.color }}
              />
              <span className="leading-tight">{cls.shortCategory}</span>
            </span>
            <span className="font-mono text-[9.5px] text-muted-foreground">
              {classDepthRangeLabel(cls, ukcPct)}
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

/* ---------------- 6. Blok Legenda Batimetri (Siap Digabung ke Legenda Zona) ---------------- */

export function BathymetryLegendSection({
  compact = false,
  dividerTop = false,
  showShading = true,
  showContours = true,
  showSoundings = true,
}: {
  compact?: boolean;
  /** Tambahkan garis pemisah atas jika diletakkan di bawah legenda Zona Wisata / Zona Mitigasi */
  dividerTop?: boolean;
  showShading?: boolean;
  showContours?: boolean;
  showSoundings?: boolean;
}) {
  if (!showShading && !showContours && !showSoundings) return null;

  const classes = [
    { label: "< 0 m (Di atas LLWS)", color: "#e8dfb8" },
    { label: "0 – 1 m (Sangat Dangkal)", color: "#d7f0eb" },
    { label: "1 – 2 m (Dangkal)", color: "#b4e2dc" },
    { label: "2 – 3 m (Dangkal Menengah)", color: "#86cde0" },
    { label: "3 – 4 m (Menengah)", color: "#58b0d4" },
    { label: "> 4 m (Relatif Dalam)", color: "#358ab8" },
  ];

  return (
    <div className={cn(dividerTop && "mt-2 border-t border-border/70 pt-2")}>
      <div className="flex items-center justify-between gap-1.5">
        <p className="text-[10px] font-bold tracking-wide text-muted-foreground uppercase">
          Batimetri (Datum LLWS)
        </p>
        <span className="rounded-full border border-reef-500/30 bg-reef-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-reef-700 dark:text-reef-300">
          Data asli
        </span>
      </div>
      <div className={cn("mt-1.5 flex flex-col", compact ? "gap-1 text-[10.5px]" : "gap-1.5 text-[11px]")}>
        {showShading
          ? classes.map((c) => (
              <span key={c.label} className="flex items-center gap-1.5 text-foreground">
                <span
                  className="h-2.5 w-3.5 shrink-0 rounded-[3px] border border-black/15"
                  style={{ backgroundColor: c.color }}
                />
                <span className="leading-tight">{c.label}</span>
              </span>
            ))
          : null}
        {showContours ? (
          <span className="mt-0.5 flex items-center gap-1.5 text-muted-foreground">
            <span className="inline-block w-3.5 border-t-2 border-[#215c82]" />
            Kontur 0,5 m (tebal tiap 1 m)
          </span>
        ) : null}
        {showSoundings ? (
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span className="inline-block w-3.5 text-center font-mono text-[9.5px] font-bold text-[#10354f] dark:text-ocean-200">
              2.8
            </span>
            Titik &amp; Sounding USV (8.909 titik)
          </span>
        ) : null}
      </div>
    </div>
  );
}

/* ---------------- 6. Kontrol Cepat Layer Batimetri (Reusable untuk Semua Menu Peta) ---------------- */

export function BathymetryControlBar({
  state,
  onChange,
  onFocusSurvey,
}: {
  state: BathymetryControlState;
  onChange: (next: BathymetryControlState) => void;
  onFocusSurvey?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-ocean-500/25 bg-ocean-500/[0.05] px-3 py-2 text-[11.5px]">
      <span className="inline-flex items-center gap-1.5 font-bold text-ocean-800 dark:text-ocean-200">
        <Waves className="size-3.5 text-primary" />
        Layer Batimetri:
      </span>

      <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-foreground">
        <input
          type="checkbox"
          checked={state.enabled && state.showShading}
          onChange={(e) =>
            onChange({
              ...state,
              enabled: e.target.checked || state.showContours || state.showSoundings,
              showShading: e.target.checked,
            })
          }
          className="accent-primary"
        />
        Shading DEM
      </label>

      <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-foreground">
        <input
          type="checkbox"
          checked={state.enabled && state.showContours}
          onChange={(e) =>
            onChange({
              ...state,
              enabled: state.showShading || e.target.checked || state.showSoundings,
              showContours: e.target.checked,
            })
          }
          className="accent-primary"
        />
        Kontur 0,5 m
      </label>

      <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-foreground">
        <input
          type="checkbox"
          checked={state.enabled && state.showSoundings}
          onChange={(e) =>
            onChange({
              ...state,
              enabled: state.showShading || state.showContours || e.target.checked,
              showSoundings: e.target.checked,
            })
          }
          className="accent-primary"
        />
        Titik Sounding (8.909)
      </label>

      {state.enabled ? (
        <div className="flex items-center gap-2 pl-1">
          <span className="text-[11px] text-muted-foreground">Opasitas</span>
          <Slider
            value={[Math.round(state.opacity * 100)]}
            min={25}
            max={100}
            step={5}
            onValueChange={(v) => onChange({ ...state, opacity: (v[0] ?? 85) / 100 })}
            className="w-20"
          />
          <span className="font-mono text-[10.5px] font-semibold text-foreground">
            {Math.round(state.opacity * 100)}%
          </span>
        </div>
      ) : null}

      {onFocusSurvey ? (
        <button
          type="button"
          onClick={onFocusSurvey}
          className="ml-auto inline-flex items-center gap-1 rounded-lg border border-primary/35 bg-white/85 px-2.5 py-1 text-[11px] font-semibold text-primary transition-colors hover:bg-primary hover:text-white dark:bg-ocean-900/80"
        >
          <Crosshair className="size-3" />
          Zoom ke Batimetri
        </button>
      ) : null}
    </div>
  );
}
