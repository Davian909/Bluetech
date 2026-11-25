"use client";

/**
 * Peta Laut Pantai Losari – Kedalaman Perairan (DATA NYATA).
 * Menggantikan sepenuhnya peta demo Selat Sunda dengan:
 *  - Seluruh 8.909 titik ukur USV (7.113 QC=OK + 1.796 QC=CHECK, datum resmi LLWS)
 *  - Permukaan kontinyu & kontur isobath 0,5 m dari DEM_Apache_Makassar.tif
 *  - Daratan datar kuning & garis pantai nyata Sentinel-2 (10 m) + label OSM lokal
 * Menggunakan 1 set komponen batimetri bersama (bathymetry-layers.tsx).
 */

import { useEffect, useRef, useState } from "react";
import { MapContainer, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import type L from "leaflet";
import { Crosshair, Minus, MousePointerClick, Plus, Waves } from "lucide-react";
import {
  DEFAULT_BATHY_STATE,
  fetchBathySummary,
  type BathymetryControlState,
  type BathySummaryData,
} from "@/lib/batimetri-data";
import {
  BathymetryLegendSection,
  BathymetryMapLayers,
  NauticalChartBackdropLayers,
  NauticalChartChromeOverlays,
} from "./bathymetry-layers";
import { Slider } from "@/components/ui/slider";

function ChartBridge({
  onReady,
  surveyBounds,
}: {
  onReady: (m: L.Map) => void;
  surveyBounds?: [[number, number], [number, number]];
}) {
  const map = useMap();
  useEffect(() => {
    onReady(map);
  }, [map, onReady]);

  useEffect(() => {
    if (surveyBounds) {
      map.fitBounds(surveyBounds, { padding: [36, 36], maxZoom: 17 });
    }
  }, [map, surveyBounds]);

  return null;
}

export function NauticalChartCard() {
  const mapRef = useRef<L.Map | null>(null);
  const [summary, setSummary] = useState<BathySummaryData | null>(null);
  const [bathyState, setBathyState] = useState<BathymetryControlState>(DEFAULT_BATHY_STATE);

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

  const surveyBounds = summary?.surveyBounds;
  const studyBounds = summary?.studyAreaBounds;

  return (
    <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
      {/* Header kartu */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <Waves className="size-5 text-ocean-700 dark:text-ocean-200" strokeWidth={2.2} />
          <div>
            <h3 className="text-[16px] font-bold text-foreground">
              Peta Laut Pantai Losari – Kedalaman Perairan
            </h3>
            <p className="text-[11.5px] text-muted-foreground">
              Survei USV RTK + Palem (seluruh 8.909 titik) &amp; DEM Apache Makassar · Datum Vertikal{" "}
              <b>LLWS</b>
            </p>
          </div>
        </div>
        <span className="rounded-full border border-ocean-500/30 bg-ocean-500/10 px-2.5 py-1 text-[11px] font-semibold text-ocean-700 dark:text-ocean-200">
          Data Nyata · Bukan untuk navigasi
        </span>
      </div>

      <div className="grid lg:h-[550px] lg:grid-cols-[minmax(0,1fr)_310px]">
        {/* Kanvas Peta Laut */}
        <div className="relative h-[440px] border-b border-border/60 md:h-[480px] lg:h-full lg:border-b-0 lg:border-r">
          <MapContainer
            center={[-5.1401, 119.4033]}
            zoom={16}
            minZoom={13}
            maxZoom={20}
            zoomSnap={0.5}
            zoomControl={false}
            attributionControl={false}
            className="chart-sea size-full"
          >
            <NauticalChartBackdropLayers />
            <BathymetryMapLayers state={bathyState} />
            <ChartBridge onReady={(m) => (mapRef.current = m)} surveyBounds={surveyBounds} />
          </MapContainer>

          <NauticalChartChromeOverlays
            showTitleBlock
            scaleLabel="Skala 1 : 5.000 — kedalaman dalam meter (LLWS)"
          />

          {/* Kontrol zoom & fokus kanan bawah */}
          <div className="absolute right-3 bottom-3 z-[710] flex flex-col gap-1.5">
            {surveyBounds ? (
              <button
                type="button"
                onClick={() => mapRef.current?.fitBounds(surveyBounds, { padding: [36, 36], maxZoom: 17 })}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-cream-300 bg-white text-ocean-700 shadow-sm hover:bg-cream-100"
                title="Pusatkan ke Area Survei Batimetri (365 × 360 m)"
                aria-label="Pusatkan ke area survei batimetri"
              >
                <Crosshair className="size-4" />
              </button>
            ) : null}
            <div className="flex flex-col overflow-hidden rounded-lg border border-cream-300 bg-white shadow-sm">
              <button
                type="button"
                onClick={() => mapRef.current?.zoomIn()}
                className="flex h-8 w-8 items-center justify-center text-ocean-700 hover:bg-cream-100"
                aria-label="Perbesar peta laut"
              >
                <Plus className="size-4" />
              </button>
              <div className="border-t border-cream-300" />
              <button
                type="button"
                onClick={() => mapRef.current?.zoomOut()}
                className="flex h-8 w-8 items-center justify-center text-ocean-700 hover:bg-cream-100"
                aria-label="Perkecil peta laut"
              >
                <Minus className="size-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Panel Samping: Kontrol Layer, Legenda, & Ringkasan Statistik Nyata */}
        <aside className="flex flex-col gap-4 overflow-y-auto p-4 lg:p-5">
          {/* Kontrol toggle layer terpisah (Excel vs TIFF) + opacity */}
          <div className="rounded-xl border border-border/70 bg-secondary/35 p-3">
            <p className="text-[10.5px] font-bold tracking-wider text-muted-foreground uppercase">
              Kontrol Layer Batimetri
            </p>
            <div className="mt-2 flex flex-col gap-1.5 text-[12px]">
              <label className="flex cursor-pointer items-center gap-2 font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={bathyState.showShading}
                  onChange={(e) => setBathyState((s) => ({ ...s, showShading: e.target.checked }))}
                  className="accent-primary"
                />
                Shading Kedalaman (DEM TIFF)
              </label>
              <label className="flex cursor-pointer items-center gap-2 font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={bathyState.showContours}
                  onChange={(e) => setBathyState((s) => ({ ...s, showContours: e.target.checked }))}
                  className="accent-primary"
                />
                Kontur Isobath 0,5 m (DEM TIFF)
              </label>
              <label className="flex cursor-pointer items-center gap-2 font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={bathyState.showSoundings}
                  onChange={(e) => setBathyState((s) => ({ ...s, showSoundings: e.target.checked }))}
                  className="accent-primary"
                />
                Titik Sounding (Seluruh 8.909 titik USV)
              </label>
            </div>

            <div className="mt-3 border-t border-border/60 pt-2.5">
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span>Transparansi Layer</span>
                <span className="font-mono font-bold text-foreground">
                  {Math.round(bathyState.opacity * 100)}%
                </span>
              </div>
              <Slider
                value={[Math.round(bathyState.opacity * 100)]}
                min={25}
                max={100}
                step={5}
                onValueChange={(v) => setBathyState((s) => ({ ...s, opacity: (v[0] ?? 85) / 100 }))}
                className="mt-1.5"
              />
            </div>

            {studyBounds && surveyBounds ? (
              <div className="mt-2.5 flex gap-1.5">
                <button
                  type="button"
                  onClick={() => mapRef.current?.fitBounds(surveyBounds, { padding: [36, 36], maxZoom: 17 })}
                  className="flex-1 rounded-lg bg-primary/12 px-2 py-1 text-[11px] font-semibold text-primary hover:bg-primary/20"
                >
                  Area Survei
                </button>
                <button
                  type="button"
                  onClick={() => mapRef.current?.fitBounds(studyBounds, { padding: [18, 18], maxZoom: 14 })}
                  className="flex-1 rounded-lg border border-border bg-card px-2 py-1 text-[11px] font-semibold text-foreground hover:bg-secondary"
                >
                  Seluruh Losari
                </button>
              </div>
            ) : null}
          </div>

          <BathymetryLegendSection />

          {/* Statistik Nyata */}
          <div className="grid grid-cols-2 gap-2">
            {[
              {
                label: "Kedalaman Maks.",
                val: summary ? `${summary.sources.excel.depthMaxM.toFixed(2)} m` : "—",
              },
              {
                label: "Rata-rata",
                val: summary ? `${summary.sources.excel.depthMeanM.toFixed(2)} m` : "—",
              },
              {
                label: "Total Titik USV",
                val: summary
                  ? `${(summary.sources.excel.usedPoints ?? summary.sources.excel.totalRows).toLocaleString("id-ID")}`
                  : "—",
              },
              {
                label: "Datum Vertikal",
                val: summary?.datum ?? "LLWS",
              },
            ].map((s) => (
              <div key={s.label} className="rounded-lg border border-border/70 bg-secondary/40 p-2">
                <p className="text-[10px] text-muted-foreground">{s.label}</p>
                <p className="mt-0.5 font-mono text-[12.5px] font-bold text-foreground">{s.val}</p>
              </div>
            ))}
          </div>

          <p className="flex items-start gap-2 text-[11.5px] leading-relaxed text-muted-foreground">
            <MousePointerClick className="mt-0.5 size-4 shrink-0 text-primary" />
            Klik angka kedalaman di laut untuk melihat detail kedalaman, koordinat desimal &amp; DMS,
            datum LLWS, dan perbandingan nilai DEM TIFF.
          </p>

          <div className="rounded-lg border border-border/70 bg-secondary/50 p-2.5 text-[11px] leading-relaxed text-muted-foreground">
            <b>Sumber &amp; Penafian:</b> Survei USV RTK + Palem &amp; DEM Apache Makassar (RMSE Excel vs
            DEM {summary?.sources.crossCheck.rmseM !== null && summary?.sources.crossCheck.rmseM !== undefined ? `${(summary.sources.crossCheck.rmseM * 100).toFixed(1)} cm` : "1,3 cm"}).{" "}
            <b>Bukan untuk navigasi pelayaran.</b>
          </div>
        </aside>
      </div>
    </div>
  );
}
