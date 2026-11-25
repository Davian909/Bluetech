"use client";

/**
 * Menu PETA INTERAKTIF — mencakup SELURUH data Kawasan Pantai Losari dalam 1 peta:
 *  - 7 output raster olahan (Kebencanaan, Pariwisata, Infrastruktur)
 *  - Batimetri Nyata (Shading DEM + Kontur 0,5 m + seluruh 8.909 titik Sounding USV, LLWS)
 *  - Mode "Peta Laut" (gaya nautical chart klasik Pantai Losari) + Satelit Esri + OSM
 *  - Zona Potensial Wisata + 8 titik atraksi berfoto
 *  - Zona Mitigasi Bencana + titik laporan/mitigasi warga
 *  - Panel Hasil Analisis Kesesuaian & Sensitivitas Monte Carlo (Indikator Batimetri)
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import type L from "leaflet";
import {
  AlertCircle,
  Compass,
  Crosshair,
  Eye,
  EyeOff,
  Info,
  Layers,
  Map as MapIcon,
  RotateCcw,
  ShieldAlert,
  Waves,
} from "lucide-react";
import {
  fetchManifest,
  fetchZonaMitigasi,
  fetchZonaWisata,
  LOKASI_LOSARI_COORDS,
  LOSARI_SURVEY_BATHY_CENTER,
  resolveDestinationVisual,
  type AtraksiItem,
  type LosariManifest,
  type RasterLayerMeta,
} from "@/lib/losari-data";
import {
  DEFAULT_BATHY_STATE,
  type BathymetryControlState,
} from "@/lib/batimetri-data";
import {
  LosariMapNoSsr,
  type LosariBasemap,
  type LosariGeoJsonLayer,
  type LosariPointMarker,
  type LosariRasterOverlay,
} from "./losari-map-loader";
import { BathymetryLegendSection } from "./bathymetry-layers";
import { LosariAnalysisPanel } from "./losari-analysis-panel";
import { Checkbox } from "@/components/ui/checkbox";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";

const KATEGORI_URUT: RasterLayerMeta["category"][] = [
  "Kebencanaan",
  "Pariwisata",
  "Infrastruktur",
];

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function RasterLegendBlock({ layer }: { layer: RasterLayerMeta }) {
  if (layer.legend.type === "gradient") {
    return (
      <div className="mt-1.5">
        <div
          className="h-2.5 w-full rounded-full border border-black/10"
          style={{ background: layer.legend.gradient }}
        />
        <div className="mt-1 flex justify-between text-[10px] text-muted-foreground">
          <span>{layer.legend.minLabel}</span>
          <span>{layer.legend.midLabel}</span>
          <span>{layer.legend.maxLabel}</span>
        </div>
        {layer.valueRangeLocal ? (
          <p className="mt-1 text-[10.5px] text-muted-foreground">
            Rentang lokal Losari:{" "}
            <b className="font-mono text-foreground">
              {layer.valueRangeLocal[0]} – {layer.valueRangeLocal[1]}
            </b>
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
      {layer.legend.items.map((it) => (
        <span key={it.label} className="inline-flex items-center gap-1.5 text-[11px] text-foreground/90">
          <span
            className="size-2.5 shrink-0 rounded-[3px] border border-black/15"
            style={{ backgroundColor: it.color }}
          />
          {it.label}
        </span>
      ))}
    </div>
  );
}

interface ReportPointRow {
  id: string;
  code: string;
  category: string;
  location: string;
  description: string;
  status: string;
}

export function PublicPeta() {
  const [manifest, setManifest] = useState<LosariManifest | null>(null);
  const [syncedRasters, setSyncedRasters] = useState<RasterLayerMeta[]>([]);
  const [zonaWisataGeo, setZonaWisataGeo] = useState<GeoJSON.FeatureCollection | null>(null);
  const [zonaMitigasiGeo, setZonaMitigasiGeo] = useState<GeoJSON.FeatureCollection | null>(null);
  const [atraksiList, setAtraksiList] = useState<AtraksiItem[]>([]);
  const [reportRows, setReportRows] = useState<ReportPointRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [basemap, setBasemap] = useState<LosariBasemap>("satelit");
  const [visibleMap, setVisibleMap] = useState<Record<string, boolean>>({});
  const [opacityMap, setOpacityMap] = useState<Record<string, number>>({});
  const [bathyState, setBathyState] = useState<BathymetryControlState>(DEFAULT_BATHY_STATE);
  const [showZonaWisata, setShowZonaWisata] = useState(false);
  const [showTitikWisata, setShowTitikWisata] = useState(true);
  const [showZonaMitigasi, setShowZonaMitigasi] = useState(false);
  const [showTitikMitigasi, setShowTitikMitigasi] = useState(true);
  const [focus, setFocus] = useState<{ lat: number; lon: number; zoom?: number; seq: number } | null>(null);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      fetchManifest(),
      fetchZonaWisata(),
      fetchZonaMitigasi(),
      fetch("/api/datasets?public=1", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch("/api/attractions", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch("/api/reports", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ])
      .then(([m, zw, zm, dsResp, attrResp, repResp]) => {
        if (!mounted) return;
        setManifest(m);
        setZonaWisataGeo(zw);
        setZonaMitigasiGeo(zm);

        const dbItems: {
          slug: string;
          name: string;
          description: string;
          note: string | null;
          category: string;
          defaultOn: boolean;
        }[] | null = Array.isArray(dsResp?.items) ? dsResp.items : null;

        let merged: RasterLayerMeta[] = m.rasters;
        if (dbItems) {
          const bySlug = new Map(dbItems.map((d) => [d.slug, d]));
          merged = m.rasters
            .filter((r) => bySlug.has(r.id))
            .map((r) => {
              const d = bySlug.get(r.id)!;
              const cat = (
                d.category === "Kebencanaan" ||
                d.category === "Pariwisata" ||
                d.category === "Infrastruktur"
                  ? d.category
                  : r.category
              ) as RasterLayerMeta["category"];
              return {
                ...r,
                name: d.name || r.name,
                description: d.description || r.description,
                note: d.note,
                category: cat,
                defaultVisible: d.defaultOn,
              };
            });
        }

        setSyncedRasters(merged);
        const vis: Record<string, boolean> = {};
        const op: Record<string, number> = {};
        for (const r of merged) {
          vis[r.id] = r.defaultVisible;
          op[r.id] = 0.72;
        }
        if (merged.length > 0 && !Object.values(vis).some(Boolean)) {
          vis[merged[0].id] = true;
        }
        setVisibleMap(vis);
        setOpacityMap(op);

        if (Array.isArray(attrResp?.items)) {
          setAtraksiList(
            attrResp.items.map(
              (it: {
                id: string;
                code?: string | null;
                name: string;
                category: string;
                tourismType: string;
                description: string;
                operator?: string | null;
                lat: number;
                lon: number;
              }) => ({
                id: it.id,
                osm_id: it.code ?? it.id,
                name: it.name,
                original_name: it.name,
                tourism: it.tourismType,
                kategori: it.category,
                artwork_type: null,
                operator: it.operator ?? null,
                deskripsi: it.description,
                lat: it.lat,
                lon: it.lon,
              }),
            ),
          );
        } else {
          setAtraksiList(m.vectors.ringkasan.atraksiWisata ?? []);
        }

        if (Array.isArray(repResp?.items)) {
          setReportRows(repResp.items as ReportPointRow[]);
        }
      })
      .catch((e) => {
        if (mounted) setError(e instanceof Error ? e.message : "Gagal memuat katalog peta");
      });
    return () => {
      mounted = false;
    };
  }, []);

  const activeRasters = useMemo(
    () => syncedRasters.filter((r) => visibleMap[r.id]),
    [syncedRasters, visibleMap],
  );

  const mapRasters: LosariRasterOverlay[] = useMemo(
    () =>
      activeRasters.map((r, idx) => ({
        id: r.id,
        url: r.url,
        bounds: r.bounds,
        opacity: opacityMap[r.id] ?? 0.72,
        zIndex: 200 + idx,
      })),
    [activeRasters, opacityMap],
  );

  const extraGeojsons = useMemo<LosariGeoJsonLayer[]>(() => {
    const out: LosariGeoJsonLayer[] = [];
    if (showZonaWisata && zonaWisataGeo) {
      out.push({
        id: "peta-zona-wisata",
        data: zonaWisataGeo,
        style: (f?: GeoJSON.Feature): L.PathOptions => {
          const warna = (f?.properties?.warna as string) || "#0ea5e9";
          return { color: warna, fillColor: warna, weight: 1.6, opacity: 0.9, fillOpacity: 0.35 };
        },
        hoverTooltip: (f: GeoJSON.Feature) => {
          const p = f.properties || {};
          return `<div style="font-family:var(--font-sans),sans-serif;line-height:1.4;">
            <strong style="font-size:12.5px;color:#072c47;">Zona Wisata: ${escapeHtml(String(p.kelas ?? "-"))}</strong>
            <div style="font-size:11px;color:#146795;">Luas: ${Number(p.luas_ha ?? 0).toLocaleString("id-ID")} Ha</div>
            <p style="margin:3px 0 0;font-size:11px;color:#0b3d5f;">${escapeHtml(String(p.ringkas ?? ""))}</p>
          </div>`;
        },
      });
    }
    if (showZonaMitigasi && zonaMitigasiGeo) {
      out.push({
        id: "peta-zona-mitigasi",
        data: zonaMitigasiGeo,
        style: (f?: GeoJSON.Feature): L.PathOptions => {
          const warna = (f?.properties?.warna as string) || "#ef4444";
          const isSemp = f?.properties?.zona_mitigasi_bencana === "Sempadan Pantai";
          return {
            color: warna,
            fillColor: warna,
            weight: isSemp ? 2 : 1.6,
            dashArray: isSemp ? "5 4" : undefined,
            opacity: 0.92,
            fillOpacity: isSemp ? 0.28 : 0.38,
          };
        },
        hoverTooltip: (f: GeoJSON.Feature) => {
          const p = f.properties || {};
          return `<div style="font-family:var(--font-sans),sans-serif;line-height:1.4;">
            <strong style="font-size:12.5px;color:#072c47;">${escapeHtml(String(p.zona_mitigasi_bencana ?? "-"))}</strong>
            <div style="font-size:11px;color:#146795;">Luas: ${Number(p.luas_ha ?? 0).toLocaleString("id-ID")} Ha</div>
            <p style="margin:3px 0 0;font-size:11px;color:#0b3d5f;">${escapeHtml(String(p.arahan ?? p.ringkas ?? ""))}</p>
          </div>`;
        },
      });
    }
    return out;
  }, [showZonaWisata, zonaWisataGeo, showZonaMitigasi, zonaMitigasiGeo]);

  const markers = useMemo<LosariPointMarker[]>(() => {
    const out: LosariPointMarker[] = [];
    if (showTitikWisata) {
      for (const a of atraksiList) {
        const vis = resolveDestinationVisual(a);
        out.push({
          id: `attr-${a.id}`,
          lat: a.lat,
          lon: a.lon,
          title: vis.title,
          category: vis.category,
          description: vis.description,
          color: a.tourism === "museum" ? "#0f507a" : "#7c3aed",
          glyph: a.tourism === "museum" ? "museum" : "art",
          photo: vis.photo,
          photoAlt: vis.title,
          extra: a.operator ? `Pengelola: ${a.operator}` : null,
        });
      }
    }
    if (showTitikMitigasi) {
      // Kelompokkan titik laporan/mitigasi pada sub-lokasi Losari (sedikit offset bila lokasi sama)
      const seenLoc = new Map<string, number>();
      for (const r of reportRows) {
        const base = LOKASI_LOSARI_COORDS[r.location];
        if (!base) continue;
        const cnt = seenLoc.get(r.location) ?? 0;
        seenLoc.set(r.location, cnt + 1);
        out.push({
          id: `rep-${r.id}`,
          lat: base[0] + cnt * 0.0005,
          lon: base[1] + cnt * 0.0005,
          title: `${r.category} (${r.code})`,
          category: `Titik Mitigasi · ${r.status.toUpperCase()}`,
          description: r.description,
          color: r.status === "selesai" ? "#1e9c80" : r.status === "diproses" ? "#d97706" : "#dc2626",
          glyph: "shield",
          extra: `Lokasi: ${r.location}`,
        });
      }
    }
    return out;
  }, [showTitikWisata, atraksiList, showTitikMitigasi, reportRows]);

  const toggleLayer = (id: string, checked: boolean) => {
    setVisibleMap((prev) => ({ ...prev, [id]: checked }));
  };

  const soloLayer = (id: string, scrollToMap = false) => {
    const next: Record<string, boolean> = {};
    for (const r of syncedRasters) next[r.id] = r.id === id;
    setVisibleMap(next);
    if (scrollToMap) {
      requestAnimationFrame(() => {
        document.getElementById("kanvas-peta-raster")?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  };

  const resetDefault = () => {
    const vis: Record<string, boolean> = {};
    const op: Record<string, number> = {};
    for (const r of syncedRasters) {
      vis[r.id] = r.defaultVisible;
      op[r.id] = 0.72;
    }
    if (syncedRasters.length > 0 && !Object.values(vis).some(Boolean)) {
      vis[syncedRasters[0].id] = true;
    }
    setVisibleMap(vis);
    setOpacityMap(op);
    setBathyState(DEFAULT_BATHY_STATE);
    setShowZonaWisata(false);
    setShowTitikWisata(true);
    setShowZonaMitigasi(false);
    setShowTitikMitigasi(true);
  };

  const hideAllRasters = () => {
    const vis: Record<string, boolean> = {};
    for (const r of syncedRasters) vis[r.id] = false;
    setVisibleMap(vis);
  };

  const activateNauticalMode = () => {
    setBasemap("nautical");
    setBathyState({ enabled: true, showShading: true, showContours: true, showSoundings: true, opacity: 0.9 });
    // Matikan raster opaque agar nuansa Peta Laut jernih, tetapi pengguna tetap bisa menyalakannya kapan saja
    hideAllRasters();
    setFocus({
      lat: LOSARI_SURVEY_BATHY_CENTER[0],
      lon: LOSARI_SURVEY_BATHY_CENTER[1],
      zoom: 16,
      seq: Date.now(),
    });
  };

  const focusPoint = useCallback((lat: number, lon: number, zoom = 17) => {
    setFocus({ lat, lon, zoom, seq: Date.now() });
    requestAnimationFrame(() => {
      document.getElementById("kanvas-peta-raster")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }, []);

  const hasAnyLegend =
    activeRasters.length > 0 || showZonaWisata || showZonaMitigasi || bathyState.enabled;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-7 md:px-6 md:py-9">
      {/* Kepala halaman & pemilih mode peta */}
      <section className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-ocean-500/12 px-3 py-1 text-[11.5px] font-semibold text-ocean-700 dark:text-ocean-200">
              <MapIcon className="size-3.5" />
              Kawasan Pantai Losari · WebGIS Terpadu &amp; Peta Laut
            </span>
            <h1 className="mt-2 text-[23px] font-bold tracking-tight text-foreground md:text-[26px]">
              Peta Interaktif Kawasan Pantai Losari
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setBasemap("satelit")}
              className={cn(
                "rounded-xl border px-3 py-1.5 text-[12px] font-semibold transition-colors",
                basemap === "satelit"
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              Satelit (Esri)
            </button>
            <button
              type="button"
              onClick={() => setBasemap("standard")}
              className={cn(
                "rounded-xl border px-3 py-1.5 text-[12px] font-semibold transition-colors",
                basemap === "standard"
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              Peta Jalan (OSM)
            </button>
            <button
              type="button"
              onClick={activateNauticalMode}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[12px] font-semibold transition-colors",
                basemap === "nautical"
                  ? "border-[#8a7c4e] bg-[#f7f6ee] text-[#173c58] shadow-xs"
                  : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              <Waves className="size-3.5" />
              Mode Peta Laut
            </button>
            <button
              type="button"
              onClick={() => focusPoint(LOSARI_SURVEY_BATHY_CENTER[0], LOSARI_SURVEY_BATHY_CENTER[1], 16)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-primary/35 bg-primary/8 px-3 py-1.5 text-[12px] font-semibold text-primary hover:bg-primary/15"
            >
              <Crosshair className="size-3.5" />
              Zoom Batimetri
            </button>
          </div>
        </div>
        <p className="max-w-3xl text-[13.5px] leading-relaxed text-muted-foreground">
          Satu peta interaktif yang menggabungkan <b>7 layer raster olahan</b>, <b>Batimetri nyata
          (seluruh 8.909 titik USV &amp; DEM 0,1 m, datum LLWS)</b>, <b>Zona &amp; Titik Wisata</b>, serta{" "}
          <b>Zona &amp; Titik Mitigasi</b>. Aktifkan <b>Mode Peta Laut</b> untuk tampilan gaya peta
          hidrografi Pantai Losari lengkap dengan kontur 0,5 m dan angka kedalaman.
        </p>
      </section>

      {error ? (
        <div className="flex items-center gap-2.5 rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-[13px] text-destructive">
          <AlertCircle className="size-4.5 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {/* Workbench Peta: Panel Kontrol Layer Berkelompok Kiri + Peta Kanan */}
      <section className="grid gap-5 lg:grid-cols-[345px_1fr]">
        <aside className="pub-card flex flex-col gap-4 rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2 border-b border-border/70 pb-3">
            <div className="flex items-center gap-2">
              <Layers className="size-4.5 text-primary" />
              <div>
                <h2 className="text-[14.5px] font-bold text-foreground">Kontrol Layer Terpadu</h2>
                <p className="text-[11px] text-muted-foreground">
                  Batimetri, {syncedRasters.length} raster, zona &amp; titik
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={hideAllRasters}
                title="Matikan semua layer raster"
                className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              >
                <EyeOff className="size-4" />
              </button>
              <button
                type="button"
                onClick={resetDefault}
                title="Reset ke tampilan awal"
                className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              >
                <RotateCcw className="size-4" />
              </button>
            </div>
          </div>

          <div className="flex max-h-[560px] flex-col gap-4 overflow-y-auto pr-1">
            {/* Grup 1: Batimetri Nyata */}
            <div className="rounded-xl border border-ocean-500/35 bg-ocean-500/[0.04] p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-wider text-ocean-700 dark:text-ocean-200">
                  <Waves className="size-3.5" />
                  Batimetri (Datum LLWS)
                </p>
                <button
                  type="button"
                  onClick={() => focusPoint(LOSARI_SURVEY_BATHY_CENTER[0], LOSARI_SURVEY_BATHY_CENTER[1], 16)}
                  className="rounded-md bg-primary/12 px-1.5 py-0.5 text-[10px] font-semibold text-primary hover:bg-primary/20"
                >
                  Zoom
                </button>
              </div>

              <div className="mt-2 flex flex-col gap-1.5 text-[12px]">
                <label className="flex cursor-pointer items-center gap-2 font-medium text-foreground">
                  <Checkbox
                    checked={bathyState.enabled && bathyState.showShading}
                    onCheckedChange={(v) =>
                      setBathyState((s) => ({
                        ...s,
                        enabled: !!v || s.showContours || s.showSoundings,
                        showShading: !!v,
                      }))
                    }
                  />
                  Shading Kedalaman (DEM TIFF)
                </label>
                <label className="flex cursor-pointer items-center gap-2 font-medium text-foreground">
                  <Checkbox
                    checked={bathyState.enabled && bathyState.showContours}
                    onCheckedChange={(v) =>
                      setBathyState((s) => ({
                        ...s,
                        enabled: s.showShading || !!v || s.showSoundings,
                        showContours: !!v,
                      }))
                    }
                  />
                  Kontur Isobath 0,5 m (DEM)
                </label>
                <label className="flex cursor-pointer items-center gap-2 font-medium text-foreground">
                  <Checkbox
                    checked={bathyState.enabled && bathyState.showSoundings}
                    onCheckedChange={(v) =>
                      setBathyState((s) => ({
                        ...s,
                        enabled: s.showShading || s.showContours || !!v,
                        showSoundings: !!v,
                      }))
                    }
                  />
                  Titik &amp; Angka Sounding (8.909 titik USV)
                </label>
              </div>

              {bathyState.enabled ? (
                <div className="mt-2.5 border-t border-border/60 pt-2">
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>Opasitas Batimetri</span>
                    <span className="font-mono font-semibold text-foreground">
                      {Math.round(bathyState.opacity * 100)}%
                    </span>
                  </div>
                  <Slider
                    value={[Math.round(bathyState.opacity * 100)]}
                    min={25}
                    max={100}
                    step={5}
                    onValueChange={(vals) =>
                      setBathyState((s) => ({ ...s, opacity: (vals[0] ?? 85) / 100 }))
                    }
                    className="mt-1.5"
                  />
                </div>
              ) : null}
            </div>

            {/* Grup 2: Zona & Titik Wisata + Mitigasi */}
            <div className="rounded-xl border border-border/75 bg-card/60 p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Vektor Zona &amp; Titik Fitur
              </p>
              <div className="mt-2 flex flex-col gap-2 text-[12px]">
                <label className="flex cursor-pointer items-center gap-2 font-medium text-foreground">
                  <Checkbox checked={showZonaWisata} onCheckedChange={(v) => setShowZonaWisata(!!v)} />
                  <Compass className="size-3.5 text-reef-600" />
                  Poligon Zona Potensial Wisata
                </label>
                <label className="flex cursor-pointer items-center gap-2 font-medium text-foreground">
                  <Checkbox checked={showTitikWisata} onCheckedChange={(v) => setShowTitikWisata(!!v)} />
                  <span className="size-2.5 rounded-full bg-[#0f507a]" />
                  Titik Atraksi Wisata ({atraksiList.length} titik berfoto)
                </label>
                <label className="flex cursor-pointer items-center gap-2 font-medium text-foreground">
                  <Checkbox checked={showZonaMitigasi} onCheckedChange={(v) => setShowZonaMitigasi(!!v)} />
                  <ShieldAlert className="size-3.5 text-destructive" />
                  Poligon Zona Mitigasi &amp; Sempadan
                </label>
                <label className="flex cursor-pointer items-center gap-2 font-medium text-foreground">
                  <Checkbox checked={showTitikMitigasi} onCheckedChange={(v) => setShowTitikMitigasi(!!v)} />
                  <span className="size-2.5 rounded-full bg-[#dc2626]" />
                  Titik Laporan / Mitigasi ({reportRows.length} titik)
                </label>
              </div>
            </div>

            {/* Grup 3: 7 Layer Raster Olahan */}
            {!manifest ? (
              <p className="py-4 text-center text-[12.5px] text-muted-foreground">
                Memuat daftar layer raster...
              </p>
            ) : (
              KATEGORI_URUT.map((kat) => {
                const items = syncedRasters.filter((r) => r.category === kat);
                if (items.length === 0) return null;
                return (
                  <div key={kat} className="flex flex-col gap-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Raster · {kat}
                    </p>
                    {items.map((layer) => {
                      const isOn = !!visibleMap[layer.id];
                      const op = opacityMap[layer.id] ?? 0.72;
                      return (
                        <div
                          key={layer.id}
                          className={cn(
                            "rounded-xl border p-3 transition-colors",
                            isOn
                              ? "border-primary/45 bg-primary/[0.04]"
                              : "border-border/70 bg-card/60 hover:border-border",
                          )}
                        >
                          <div className="flex items-start gap-2.5">
                            <Checkbox
                              id={`layer-${layer.id}`}
                              checked={isOn}
                              onCheckedChange={(v) => toggleLayer(layer.id, !!v)}
                              className="mt-0.5"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-1.5">
                                <label
                                  htmlFor={`layer-${layer.id}`}
                                  className="cursor-pointer text-[12.5px] font-semibold leading-snug text-foreground"
                                >
                                  {layer.name}
                                </label>
                                <button
                                  type="button"
                                  onClick={() => soloLayer(layer.id)}
                                  title="Tampilkan hanya layer raster ini"
                                  className="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-primary hover:bg-primary/10"
                                >
                                  Fokus
                                </button>
                              </div>
                              <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                                {layer.description}
                              </p>
                            </div>
                          </div>

                          {isOn ? (
                            <div className="mt-2.5 border-t border-border/60 pt-2.5">
                              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                                <span>Transparansi</span>
                                <span className="font-mono font-semibold text-foreground">
                                  {Math.round(op * 100)}%
                                </span>
                              </div>
                              <Slider
                                value={[Math.round(op * 100)]}
                                min={15}
                                max={100}
                                step={5}
                                onValueChange={(vals) =>
                                  setOpacityMap((prev) => ({
                                    ...prev,
                                    [layer.id]: (vals[0] ?? 72) / 100,
                                  }))
                                }
                                className="mt-1.5"
                              />
                              <RasterLegendBlock layer={layer} />
                              {layer.note ? (
                                <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-warning/10 p-2 text-[10.5px] leading-snug text-warning">
                                  <Info className="mt-0.5 size-3.5 shrink-0" />
                                  <span>{layer.note}</span>
                                </p>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Kanvas peta utama */}
        <div id="kanvas-peta-raster" className="scroll-mt-24 flex flex-col gap-3">
          <div className="pub-card overflow-hidden rounded-2xl p-3">
            <LosariMapNoSsr
              height="600px"
              basemap={basemap}
              onBasemapChange={setBasemap}
              rasters={mapRasters}
              bathymetry={bathyState}
              extraGeojsons={extraGeojsons}
              markers={markers}
              focus={focus}
              bottomRightSlot={
                hasAnyLegend ? (
                  <div className="rounded-xl border border-border/80 bg-white/95 p-3 shadow-md backdrop-blur-sm dark:bg-ocean-900/95">
                    <p className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wide text-muted-foreground">
                      <Eye className="size-3.5 text-primary" />
                      Legenda Aktif
                    </p>
                    <div className="mt-2 flex max-h-[250px] flex-col gap-2 overflow-y-auto pr-1">
                      {activeRasters.map((layer) => (
                        <div key={layer.id} className="border-t border-border/50 pt-1.5 first:border-0 first:pt-0">
                          <p className="text-[11px] font-bold text-foreground">{layer.name}</p>
                          <RasterLegendBlock layer={layer} />
                        </div>
                      ))}

                      {showZonaWisata && manifest ? (
                        <div className="border-t border-border/50 pt-1.5 first:border-0 first:pt-0">
                          <p className="text-[10.5px] font-bold uppercase text-muted-foreground">Zona Wisata</p>
                          <div className="mt-1 flex flex-col gap-1 text-[10.5px]">
                            {manifest.vectors.ringkasan.zonaWisata.map((z) => (
                              <span key={z.kelas} className="flex items-center gap-1.5 text-foreground">
                                <span className="h-2 w-3 rounded-[2px]" style={{ backgroundColor: z.warna }} />
                                Potensi {z.kelas}
                              </span>
                            ))}
                          </div>
                        </div>
                      ) : null}

                      {showZonaMitigasi && manifest ? (
                        <div className="border-t border-border/50 pt-1.5 first:border-0 first:pt-0">
                          <p className="text-[10.5px] font-bold uppercase text-muted-foreground">Zona Mitigasi</p>
                          <div className="mt-1 flex flex-col gap-1 text-[10.5px]">
                            {manifest.vectors.ringkasan.zonaMitigasi.map((z) => (
                              <span key={z.zona} className="flex items-center gap-1.5 text-foreground">
                                <span className="h-2 w-3 rounded-[2px]" style={{ backgroundColor: z.warna }} />
                                {z.zona}
                              </span>
                            ))}
                          </div>
                        </div>
                      ) : null}

                      {/* Legenda Batimetri menyatu tepat di bawah legenda lainnya */}
                      {bathyState.enabled ? (
                        <BathymetryLegendSection
                          compact
                          dividerTop={activeRasters.length > 0 || showZonaWisata || showZonaMitigasi}
                        />
                      ) : null}
                    </div>
                  </div>
                ) : null
              }
            />
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-info/25 bg-info/8 p-3.5 text-[12px] leading-relaxed text-muted-foreground">
            <Info className="mt-0.5 size-4 shrink-0 text-info" />
            <p>
              Seluruh layer diselaraskan ke <b>WGS 84 (EPSG:4326)</b> pada cakupan studi{" "}
              <b>Kawasan Pantai Losari</b> (119,38°–119,42° BT, 5,16°–5,12° LS). Klik angka kedalaman di
              laut untuk melihat detail koordinat desimal/DMS (datum <b>LLWS</b>), atau klik titik
              destinasi untuk melihat foto &amp; info singkat.
            </p>
          </div>
        </div>
      </section>

      {/* Panel Output Analisis Kesesuaian & Sensitivitas (Indikator Batimetri Nyata) */}
      <LosariAnalysisPanel onFocusPoint={focusPoint} />

      {/* Tabel metadata ringkas seluruh raster */}
      {manifest ? (
        <section className="pub-card overflow-hidden rounded-2xl p-5">
          <h2 className="text-[15.5px] font-bold text-foreground">
            Ringkasan Metadata Layer Raster
          </h2>
          <p className="mt-0.5 text-[12.5px] text-muted-foreground">
            Daftar teknis 7 output raster yang ditampilkan pada peta interaktif di atas (sumber:
            inaRISK, BIG, OSM, BMKG).
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-border text-[11.5px] text-muted-foreground">
                  <th className="py-2 pr-3 font-semibold">Nama Layer</th>
                  <th className="py-2 pr-3 font-semibold">Kategori</th>
                  <th className="py-2 pr-3 font-semibold">CRS Sumber</th>
                  <th className="py-2 pr-3 font-semibold">Nilai / Skala</th>
                  <th className="py-2 font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {syncedRasters.map((r) => (
                  <tr key={r.id} className="hover:bg-secondary/40">
                    <td className="py-2.5 pr-3 font-semibold text-foreground">{r.name}</td>
                    <td className="py-2.5 pr-3 text-muted-foreground">{r.category}</td>
                    <td className="py-2.5 pr-3 font-mono text-[11.5px] text-muted-foreground">
                      {r.sourceCrs}
                    </td>
                    <td className="py-2.5 pr-3 text-muted-foreground">
                      {r.legend.type === "classes"
                        ? r.legend.items.map((i) => i.label.split(" — ")[0]).join(", ")
                        : r.valueRangeLocal
                          ? `Skala 0–1 (Losari: ${r.valueRangeLocal[0]}–${r.valueRangeLocal[1]})`
                          : "Skala 0–1"}
                    </td>
                    <td className="py-2.5">
                      <button
                        type="button"
                        onClick={() => soloLayer(r.id, true)}
                        className="rounded-lg bg-primary/10 px-2.5 py-1 text-[11.5px] font-semibold text-primary hover:bg-primary/20"
                      >
                        Tampilkan
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
