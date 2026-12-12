"use client";

/**
 * Menu PETA INTERAKTIF — SATU peta terpadu (Spesifikasi 4.1 & 4.3):
 *  - Memakai 1 Panel Layer Terpadu (MapLayerPanel) bersama 3 menu peta lainnya
 *  - Default ON: shading kedalaman, kontur 0,5 m, soundings USV (8.909 titik), titik atraksi berfoto
 *  - Mendukung Mode "Peta Laut" (gaya nautical chart Pantai Losari) + Satelit Esri + OSM
 *  - Mendukung toggle Kesesuaian Pelabuhan (UKC 10/15/20% sinkron) + kartu klik lengkap dengan tautan
 *    "Buka di Kesesuaian Pelabuhan"
 *  - Grup Bahaya: 1 checkbox + 1 dropdown (tanpa duplikat Cuaca Ekstrem & Gempa Bumi)
 *  - Panel Analisis Indikator Batimetri (MCDA) di bawah peta
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import type L from "leaflet";
import {
  AlertCircle,
  Crosshair,
  Eye,
  Map as MapIcon,
  Waves,
} from "lucide-react";
import type { MenuKey } from "@/lib/bluetech-data";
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
  fetchBathySoundings,
  type BathymetryControlState,
  type SoundingTuple,
} from "@/lib/batimetri-data";
import {
  fetchPortSuitabilityData,
  queryPortSuitabilityAtPoint,
  type PortClickQueryResult,
  type PortSuitabilityGridData,
} from "@/lib/kesesuaian-pelabuhan";
import {
  LosariMapNoSsr,
  type LosariBasemap,
  type LosariGeoJsonLayer,
  type LosariPointMarker,
  type LosariRasterOverlay,
} from "./losari-map-loader";
import {
  BathymetryLegendSection,
  PortSuitabilityLegendSection,
} from "./bathymetry-layers";
import {
  DataStatusPill,
  loadStoredLayerState,
  MapLayerPanel,
  type UnifiedMapLayerState,
} from "./map-layer-panel";
import { PortClickInfoCard } from "./public-pelabuhan";
import { LosariAnalysisPanel } from "./losari-analysis-panel";
import { cn } from "@/lib/utils";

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
      <div className="mt-1">
        <div
          className="h-2 w-full rounded-full border border-black/10"
          style={{ background: layer.legend.gradient }}
        />
        <div className="mt-0.5 flex justify-between text-[9.5px] text-muted-foreground">
          <span>{layer.legend.minLabel}</span>
          <span>{layer.legend.midLabel}</span>
          <span>{layer.legend.maxLabel}</span>
        </div>
      </div>
    );
  }
  return (
    <div className="mt-1 flex flex-wrap gap-x-2.5 gap-y-1">
      {layer.legend.items.map((it) => (
        <span key={it.label} className="inline-flex items-center gap-1 text-[10.5px] text-foreground/90">
          <span
            className="size-2.5 shrink-0 rounded-[2px] border border-black/15"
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

export function PublicPeta({ onNavigate }: { onNavigate?: (key: MenuKey) => void }) {
  const [manifest, setManifest] = useState<LosariManifest | null>(null);
  const [zonaWisataGeo, setZonaWisataGeo] = useState<GeoJSON.FeatureCollection | null>(null);
  const [zonaMitigasiGeo, setZonaMitigasiGeo] = useState<GeoJSON.FeatureCollection | null>(null);
  const [suitGrid, setSuitGrid] = useState<PortSuitabilityGridData | null>(null);
  const [soundings, setSoundings] = useState<SoundingTuple[]>([]);
  const [atraksiList, setAtraksiList] = useState<AtraksiItem[]>([]);
  const [reportRows, setReportRows] = useState<ReportPointRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [basemap, setBasemap] = useState<LosariBasemap>("satelit");
  const [layerState, setLayerState] = useState<UnifiedMapLayerState>(() =>
    loadStoredLayerState("peta"),
  );
  const [focus, setFocus] = useState<{ lat: number; lon: number; zoom?: number; seq: number } | null>(null);
  const [clickedCoord, setClickedCoord] = useState<{ lat: number; lon: number } | null>(null);

  // Muat ringan awal: hanya manifest + atraksi (default ON) — layer berat lain dimuat malas (lazy)
  useEffect(() => {
    let mounted = true;
    Promise.all([
      fetchManifest(),
      fetch("/api/attractions", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ])
      .then(([m, attrResp]) => {
        if (!mounted) return;
        setManifest(m);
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
      })
      .catch((e) => {
        if (mounted) setError(e instanceof Error ? e.message : "Gagal memuat katalog peta");
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Lazy-load Zona Wisata saat dinyalakan
  useEffect(() => {
    if (!layerState.showZonaWisata || zonaWisataGeo) return;
    let active = true;
    fetchZonaWisata()
      .then((z) => {
        if (active) setZonaWisataGeo(z);
      })
      .catch(() => {
        if (active) setError("Gagal memuat poligon Zona Potensial Wisata.");
      });
    return () => {
      active = false;
    };
  }, [layerState.showZonaWisata, zonaWisataGeo]);

  // Lazy-load Zona Mitigasi saat dinyalakan
  useEffect(() => {
    if (!layerState.showZonaMitigasi || zonaMitigasiGeo) return;
    let active = true;
    fetchZonaMitigasi()
      .then((z) => {
        if (active) setZonaMitigasiGeo(z);
      })
      .catch(() => {
        if (active) setError("Gagal memuat poligon Zona Mitigasi.");
      });
    return () => {
      active = false;
    };
  }, [layerState.showZonaMitigasi, zonaMitigasiGeo]);

  // Lazy-load Titik Laporan saat dinyalakan
  useEffect(() => {
    if (!layerState.showTitikMitigasi || reportRows.length > 0) return;
    let active = true;
    fetch("/api/reports", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((resp) => {
        if (active && Array.isArray(resp?.items)) {
          setReportRows(resp.items as ReportPointRow[]);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [layerState.showTitikMitigasi, reportRows.length]);

  // Lazy-load Grid Kesesuaian Pelabuhan & soundings saat toggle Kesesuaian ON
  useEffect(() => {
    if (!layerState.showPortSuitability || suitGrid) return;
    let active = true;
    Promise.all([fetchPortSuitabilityData(), fetchBathySoundings()])
      .then(([g, snd]) => {
        if (!active) return;
        setSuitGrid(g);
        setSoundings(snd.allPoints ?? snd.levels.z18);
      })
      .catch(() => {
        if (active) setError("Gagal memuat data Kesesuaian Pelabuhan.");
      });
    return () => {
      active = false;
    };
  }, [layerState.showPortSuitability, suitGrid]);

  const loadingHint = useMemo(() => {
    if (layerState.showPortSuitability && !suitGrid) return "Memuat data Kesesuaian Pelabuhan...";
    if (layerState.showZonaWisata && !zonaWisataGeo) return "Memuat poligon Zona Potensial Wisata...";
    if (layerState.showZonaMitigasi && !zonaMitigasiGeo) return "Memuat poligon Zona Mitigasi...";
    return null;
  }, [
    layerState.showPortSuitability,
    suitGrid,
    layerState.showZonaWisata,
    zonaWisataGeo,
    layerState.showZonaMitigasi,
    zonaMitigasiGeo,
  ]);

  const bathyControlState = useMemo<BathymetryControlState>(
    () => ({
      enabled: layerState.showDepthShading || layerState.showContours || layerState.showSoundings,
      showShading: layerState.showDepthShading,
      showContours: layerState.showContours,
      showSoundings: layerState.showSoundings,
      opacity: layerState.depthShadingOpacity,
    }),
    [
      layerState.showDepthShading,
      layerState.showContours,
      layerState.showSoundings,
      layerState.depthShadingOpacity,
    ],
  );

  const activeHazardMeta = useMemo(() => {
    if (!layerState.showHazard || !manifest) return null;
    return manifest.rasters.find((r) => r.id === layerState.hazardId) ?? null;
  }, [layerState.showHazard, layerState.hazardId, manifest]);

  const activePotensiMeta = useMemo(() => {
    if (!layerState.showPotensiWisataRaster || !manifest) return null;
    return manifest.rasters.find((r) => r.id === "potensi_wisata") ?? null;
  }, [layerState.showPotensiWisataRaster, manifest]);

  const mapRasters = useMemo<LosariRasterOverlay[]>(() => {
    const out: LosariRasterOverlay[] = [];
    if (activeHazardMeta) {
      out.push({
        id: activeHazardMeta.id,
        url: activeHazardMeta.url,
        bounds: activeHazardMeta.bounds,
        opacity: layerState.hazardOpacity,
        zIndex: 210,
      });
    }
    if (activePotensiMeta) {
      out.push({
        id: activePotensiMeta.id,
        url: activePotensiMeta.url,
        bounds: activePotensiMeta.bounds,
        opacity: layerState.potensiWisataRasterOpacity,
        zIndex: 220,
      });
    }
    return out;
  }, [activeHazardMeta, layerState.hazardOpacity, activePotensiMeta, layerState.potensiWisataRasterOpacity]);

  const extraGeojsons = useMemo<LosariGeoJsonLayer[]>(() => {
    const out: LosariGeoJsonLayer[] = [];
    if (layerState.showZonaWisata && zonaWisataGeo) {
      out.push({
        id: "peta-zona-wisata",
        data: zonaWisataGeo,
        style: (f?: GeoJSON.Feature): L.PathOptions => {
          const warna = (f?.properties?.warna as string) || "#0ea5e9";
          return {
            color: warna,
            fillColor: warna,
            weight: 1.6,
            opacity: 0.9,
            fillOpacity: layerState.zonaWisataOpacity,
          };
        },
        hoverTooltip: (f: GeoJSON.Feature) => {
          const p = f.properties || {};
          return `<div style="font-family:var(--font-sans),sans-serif;line-height:1.4;">
            <strong style="font-size:12.5px;color:#072c47;">Zona Wisata: ${escapeHtml(String(p.kelas ?? "-"))}</strong>
            <div style="font-size:11px;color:#146795;">Luas: ${Number(p.luas_ha ?? 0).toLocaleString("id-ID")} Ha · Olahan</div>
            <p style="margin:3px 0 0;font-size:11px;color:#0b3d5f;">${escapeHtml(String(p.ringkas ?? ""))}</p>
          </div>`;
        },
      });
    }
    if (layerState.showZonaMitigasi && zonaMitigasiGeo) {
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
            fillOpacity: isSemp ? Math.max(0.2, layerState.zonaMitigasiOpacity - 0.12) : layerState.zonaMitigasiOpacity,
          };
        },
        hoverTooltip: (f: GeoJSON.Feature) => {
          const p = f.properties || {};
          return `<div style="font-family:var(--font-sans),sans-serif;line-height:1.4;">
            <strong style="font-size:12.5px;color:#072c47;">${escapeHtml(String(p.zona_mitigasi_bencana ?? "-"))}</strong>
            <div style="font-size:11px;color:#146795;">Luas: ${Number(p.luas_ha ?? 0).toLocaleString("id-ID")} Ha · Olahan</div>
            <p style="margin:3px 0 0;font-size:11px;color:#0b3d5f;">${escapeHtml(String(p.arahan ?? p.ringkas ?? ""))}</p>
          </div>`;
        },
      });
    }
    return out;
  }, [
    layerState.showZonaWisata,
    layerState.zonaWisataOpacity,
    zonaWisataGeo,
    layerState.showZonaMitigasi,
    layerState.zonaMitigasiOpacity,
    zonaMitigasiGeo,
  ]);

  const markers = useMemo<LosariPointMarker[]>(() => {
    const out: LosariPointMarker[] = [];
    if (layerState.showTitikWisata) {
      for (const a of atraksiList) {
        const vis = resolveDestinationVisual(a);
        out.push({
          id: `attr-${a.id}`,
          lat: a.lat,
          lon: a.lon,
          title: vis.title,
          category: vis.category,
          description: vis.description,
          longDescription: vis.longDescription,
          color: a.tourism === "museum" ? "#0f507a" : "#7c3aed",
          glyph: a.tourism === "museum" ? "museum" : "art",
          photo: vis.photo,
          thumbnail: vis.thumbnail,
          photoAlt: vis.alt,
          credit: vis.credit,
          extra: a.operator ? `Pengelola: ${a.operator}` : null,
          dataStatus: "asli",
        });
      }
    }
    if (layerState.showTitikMitigasi) {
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
          category: `Laporan Warga · ${r.status.toUpperCase()}`,
          description: r.description,
          color: r.status === "selesai" ? "#1e9c80" : r.status === "diproses" ? "#d97706" : "#dc2626",
          glyph: "shield",
          extra: `Lokasi: ${r.location}`,
          dataStatus: "asli",
        });
      }
    }
    return out;
  }, [layerState.showTitikWisata, atraksiList, layerState.showTitikMitigasi, reportRows]);

  const portClickResult = useMemo<PortClickQueryResult | null>(() => {
    if (!layerState.showPortSuitability || !clickedCoord) return null;
    return queryPortSuitabilityAtPoint(
      clickedCoord.lat,
      clickedCoord.lon,
      suitGrid,
      soundings,
      layerState.ukcPct,
    );
  }, [layerState.showPortSuitability, layerState.ukcPct, clickedCoord, suitGrid, soundings]);

  const activateNauticalMode = () => {
    setBasemap("nautical");
    setLayerState((prev) => ({
      ...prev,
      showDepthShading: true,
      showContours: true,
      showSoundings: true,
      showHazard: false,
      showPotensiWisataRaster: false,
    }));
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
    bathyControlState.enabled ||
    layerState.showPortSuitability ||
    Boolean(activeHazardMeta) ||
    Boolean(activePotensiMeta) ||
    layerState.showZonaWisata ||
    layerState.showZonaMitigasi;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-7 md:px-6 md:py-9">
      {/* Kepala halaman & pemilih mode basemap */}
      <section className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-ocean-500/12 px-3 py-1 text-[11.5px] font-semibold text-ocean-700 dark:text-ocean-200">
              <MapIcon className="size-3.5" />
              Kawasan Pantai Losari · 1 Peta Terpadu &amp; Mode Peta Laut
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
              onClick={() =>
                focusPoint(LOSARI_SURVEY_BATHY_CENTER[0], LOSARI_SURVEY_BATHY_CENTER[1], 16)
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-primary/35 bg-primary/8 px-3 py-1.5 text-[12px] font-semibold text-primary hover:bg-primary/15"
            >
              <Crosshair className="size-3.5" />
              Zoom Batimetri
            </button>
          </div>
        </div>
        <p className="max-w-3xl text-[13.5px] leading-relaxed text-muted-foreground">
          Satu peta interaktif yang menyatukan <b>Batimetri nyata (8.909 titik USV &amp; DEM 0,1 m,
          datum LLWS)</b>, <b>Kesesuaian Pelabuhan (UKC 10/15/20%)</b>, <b>Bahaya pesisir</b>,{" "}
          <b>Zona &amp; Titik Wisata berfoto</b>, serta <b>Zona Mitigasi</b>. Gunakan panel layer di
          sisi kiri untuk mengatur kombinasi tampilan.
        </p>
      </section>

      {error ? (
        <div className="flex items-center gap-2.5 rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-[13px] text-destructive">
          <AlertCircle className="size-4.5 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {/* Workbench Peta: Panel Layer Terpadu (4.3) Kiri + 1 Kanvas Peta Kanan */}
      <section className="grid gap-5 lg:grid-cols-[335px_1fr]">
        <MapLayerPanel
          menuId="peta"
          state={layerState}
          onChange={setLayerState}
          allowMitigasiPoints
          loadingHint={loadingHint}
          onFocusBathymetry={() =>
            focusPoint(LOSARI_SURVEY_BATHY_CENTER[0], LOSARI_SURVEY_BATHY_CENTER[1], 16)
          }
        />

        <div id="kanvas-peta-raster" className="scroll-mt-24 flex flex-col gap-4">
          <div className="pub-card overflow-hidden rounded-2xl p-3">
            <LosariMapNoSsr
              height="600px"
              basemap={basemap}
              onBasemapChange={setBasemap}
              rasters={mapRasters}
              bathymetry={bathyControlState}
              portSuitability={{
                enabled: layerState.showPortSuitability,
                ukcPct: layerState.ukcPct,
                opacity: layerState.portSuitabilityOpacity,
              }}
              extraGeojsons={extraGeojsons}
              markers={markers}
              focus={focus}
              pickedPoint={layerState.showPortSuitability ? clickedCoord : null}
              onMapClick={
                layerState.showPortSuitability
                  ? (lat, lon) => setClickedCoord({ lat, lon })
                  : undefined
              }
              bottomRightSlot={
                hasAnyLegend ? (
                  <div className="rounded-xl border border-border/80 bg-white/95 p-3 shadow-md backdrop-blur-sm dark:bg-ocean-900/95">
                    <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wide text-muted-foreground uppercase">
                      <Eye className="size-3.5 text-primary" />
                      Legenda Aktif
                    </p>
                    <div className="mt-2 flex max-h-[260px] flex-col gap-2 overflow-y-auto pr-1">
                      {layerState.showPortSuitability ? (
                        <PortSuitabilityLegendSection compact ukcPct={layerState.ukcPct} />
                      ) : null}

                      {activeHazardMeta ? (
                        <div className="border-t border-border/50 pt-1.5 first:border-0 first:pt-0">
                          <div className="flex items-center justify-between gap-1">
                            <p className="text-[10.5px] font-bold text-foreground">
                              {activeHazardMeta.name}
                            </p>
                            <DataStatusPill status="olahan" />
                          </div>
                          <RasterLegendBlock layer={activeHazardMeta} />
                        </div>
                      ) : null}

                      {activePotensiMeta ? (
                        <div className="border-t border-border/50 pt-1.5 first:border-0 first:pt-0">
                          <div className="flex items-center justify-between gap-1">
                            <p className="text-[10.5px] font-bold text-foreground">
                              {activePotensiMeta.name}
                            </p>
                            <DataStatusPill status="olahan" />
                          </div>
                          <RasterLegendBlock layer={activePotensiMeta} />
                        </div>
                      ) : null}

                      {layerState.showZonaWisata && manifest ? (
                        <div className="border-t border-border/50 pt-1.5 first:border-0 first:pt-0">
                          <div className="flex items-center justify-between gap-1">
                            <p className="text-[10px] font-bold text-muted-foreground uppercase">
                              Zona Wisata
                            </p>
                            <DataStatusPill status="olahan" />
                          </div>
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

                      {layerState.showZonaMitigasi && manifest ? (
                        <div className="border-t border-border/50 pt-1.5 first:border-0 first:pt-0">
                          <div className="flex items-center justify-between gap-1">
                            <p className="text-[10px] font-bold text-muted-foreground uppercase">
                              Zona Mitigasi
                            </p>
                            <DataStatusPill status="olahan" />
                          </div>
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

                      {bathyControlState.enabled ? (
                        <BathymetryLegendSection
                          compact
                          dividerTop={
                            layerState.showPortSuitability ||
                            Boolean(activeHazardMeta) ||
                            Boolean(activePotensiMeta) ||
                            layerState.showZonaWisata ||
                            layerState.showZonaMitigasi
                          }
                          showShading={layerState.showDepthShading}
                          showContours={layerState.showContours}
                          showSoundings={layerState.showSoundings}
                        />
                      ) : null}
                    </div>
                  </div>
                ) : null
              }
            />
          </div>

          {/* Kartu klik Kesesuaian Pelabuhan (muncul bila layer Kesesuaian Pelabuhan aktif) */}
          {layerState.showPortSuitability ? (
            <PortClickInfoCard
              result={portClickResult}
              onOpenPelabuhan={onNavigate ? () => onNavigate("pub-pelabuhan") : undefined}
            />
          ) : null}
        </div>
      </section>

      {/* Panel Hasil Analisis Indikator Batimetri (MCDA & Sensitivitas) */}
      <LosariAnalysisPanel onFocusPoint={focusPoint} />
    </div>
  );
}
