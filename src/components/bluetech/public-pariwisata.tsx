"use client";

/**
 * Menu ZONA POTENSIAL WISATA — Kawasan Pantai Losari:
 *  - Poligon zona potensi wisata (kelas Tinggi, Sedang, Rendah) dengan tooltip HOVER (sticky)
 *  - Layer Batimetri bersama (shading DEM, kontur 0,5 m, seluruh 8.909 titik soundings USV)
 *  - Legenda terpadu: informasi Batimetri diletakkan menyatu di bawah legenda Zona Wisata
 *  - 8 titik destinasi lengkap dengan foto (public/images/destinasi/) & info singkat:
 *    hover menampilkan tooltip, klik menampilkan popup foto + judul + informasi singkat.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import type L from "leaflet";
import {
  Compass,
  ImageOff,
  Info,
  Landmark,
  Layers,
  MapPin,
  MousePointerClick,
  Palette,
} from "lucide-react";
import type { MenuKey } from "@/lib/bluetech-data";
import {
  fetchManifest,
  fetchZonaWisata,
  LOSARI_SURVEY_BATHY_CENTER,
  resolveDestinationVisual,
  type AtraksiItem,
  type LosariManifest,
} from "@/lib/losari-data";
import type { BathymetryControlState } from "@/lib/batimetri-data";
import {
  LosariMapNoSsr,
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
import { fetchZonaMitigasi } from "@/lib/losari-data";
import { cn } from "@/lib/utils";

type FilterKelas = "Semua" | "Tinggi" | "Sedang" | "Rendah";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function PublicPariwisata({ onNavigate }: { onNavigate: (key: MenuKey) => void }) {
  const [manifest, setManifest] = useState<LosariManifest | null>(null);
  const [zonaGeo, setZonaGeo] = useState<GeoJSON.FeatureCollection | null>(null);
  const [zonaMitigasiGeo, setZonaMitigasiGeo] = useState<GeoJSON.FeatureCollection | null>(null);
  const [liveAtraksi, setLiveAtraksi] = useState<AtraksiItem[] | null>(null);
  const [visibleDatasetSlugs, setVisibleDatasetSlugs] = useState<Set<string> | null>(null);
  const [filterKelas, setFilterKelas] = useState<FilterKelas>("Semua");
  const [layerState, setLayerState] = useState<UnifiedMapLayerState>(() =>
    loadStoredLayerState("wisata"),
  );
  const [focus, setFocus] = useState<{ lat: number; lon: number; zoom?: number; seq: number } | null>(null);
  const [sorotId, setSorotId] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      fetchManifest(),
      fetchZonaWisata(),
      fetch("/api/attractions", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch("/api/datasets?public=1", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ])
      .then(([m, z, attrResp, dsResp]) => {
        if (!mounted) return;
        setManifest(m);
        setZonaGeo(z);
        if (Array.isArray(dsResp?.items)) {
          setVisibleDatasetSlugs(new Set(dsResp.items.map((d: { slug: string }) => d.slug)));
        }
        if (Array.isArray(attrResp?.items)) {
          setLiveAtraksi(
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
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  // Lazy-load zona mitigasi hanya bila pengguna menyalakannya di panel layer
  useEffect(() => {
    if (!layerState.showZonaMitigasi || zonaMitigasiGeo) return;
    let active = true;
    fetchZonaMitigasi()
      .then((z) => {
        if (active) setZonaMitigasiGeo(z);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [layerState.showZonaMitigasi, zonaMitigasiGeo]);

  const atraksiEnriched = useMemo(() => {
    const raw = liveAtraksi ?? manifest?.vectors.ringkasan.atraksiWisata ?? [];
    return raw.map((a) => {
      const vis = resolveDestinationVisual(a);
      return {
        ...a,
        displayTitle: vis.title,
        displayCategory: vis.category,
        displayDescription: vis.description,
        displayLongDescription: vis.longDescription,
        photo: vis.photo,
        thumbnail: vis.thumbnail,
        alt: vis.alt,
        credit: vis.credit,
      };
    });
  }, [liveAtraksi, manifest]);

  const filteredGeo = useMemo<GeoJSON.FeatureCollection | null>(() => {
    if (!zonaGeo || !layerState.showZonaWisata) return null;
    if (filterKelas === "Semua") return zonaGeo;
    return {
      ...zonaGeo,
      features: zonaGeo.features.filter((f) => f.properties?.kelas === filterKelas),
    };
  }, [zonaGeo, filterKelas, layerState.showZonaWisata]);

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

  const mapRasters = useMemo<LosariRasterOverlay[]>(() => {
    if (!manifest) return [];
    const out: LosariRasterOverlay[] = [];
    const allowed = (id: string) => !visibleDatasetSlugs || visibleDatasetSlugs.has(id);
    if (layerState.showHazard && allowed(layerState.hazardId)) {
      const r = manifest.rasters.find((x) => x.id === layerState.hazardId);
      if (r) out.push({ id: r.id, url: r.url, bounds: r.bounds, opacity: layerState.hazardOpacity, zIndex: 210 });
    }
    if (layerState.showPotensiWisataRaster && allowed("potensi_wisata")) {
      const r = manifest.rasters.find((x) => x.id === "potensi_wisata");
      if (r) out.push({ id: r.id, url: r.url, bounds: r.bounds, opacity: layerState.potensiWisataRasterOpacity, zIndex: 220 });
    }
    return out;
  }, [
    manifest,
    visibleDatasetSlugs,
    layerState.showHazard,
    layerState.hazardId,
    layerState.hazardOpacity,
    layerState.showPotensiWisataRaster,
    layerState.potensiWisataRasterOpacity,
  ]);

  const extraGeojsons = useMemo<LosariGeoJsonLayer[]>(() => {
    if (!layerState.showZonaMitigasi || !zonaMitigasiGeo) return [];
    return [
      {
        id: "wisata-zona-mitigasi",
        data: zonaMitigasiGeo,
        style: (f?: GeoJSON.Feature): L.PathOptions => {
          const warna = (f?.properties?.warna as string) || "#ef4444";
          return {
            color: warna,
            fillColor: warna,
            weight: 1.5,
            opacity: 0.9,
            fillOpacity: layerState.zonaMitigasiOpacity,
          };
        },
      },
    ];
  }, [layerState.showZonaMitigasi, layerState.zonaMitigasiOpacity, zonaMitigasiGeo]);

  const markers = useMemo<LosariPointMarker[]>(() => {
    if (!layerState.showTitikWisata) return [];
    return atraksiEnriched.map((a) => ({
      id: a.id,
      lat: a.lat,
      lon: a.lon,
      title: a.displayTitle,
      category: a.displayCategory,
      description: a.displayDescription,
      longDescription: a.displayLongDescription,
      color: a.tourism === "museum" ? "#0f507a" : "#7c3aed",
      glyph: a.tourism === "museum" ? "museum" : "art",
      photo: a.photo,
      thumbnail: a.thumbnail,
      photoAlt: a.alt,
      credit: a.credit,
      extra: a.operator ? `Pengelola: ${a.operator}` : null,
      dataStatus: "asli",
    }));
  }, [atraksiEnriched, layerState.showTitikWisata]);

  const geojsonStyle = useCallback(
    (feature?: GeoJSON.Feature): L.PathOptions => {
      const warna = (feature?.properties?.warna as string) || "#0ea5e9";
      return {
        color: warna,
        fillColor: warna,
        weight: 1.8,
        opacity: 0.95,
        fillOpacity: layerState.zonaWisataOpacity,
      };
    },
    [layerState.zonaWisataOpacity],
  );

  const geojsonHoverTooltip = useCallback((feature: GeoJSON.Feature): string => {
    const p = feature.properties || {};
    const kelas = escapeHtml(String(p.kelas ?? "-"));
    const warna = escapeHtml(String(p.warna ?? "#0ea5e9"));
    const luasHa = Number(p.luas_ha ?? 0).toLocaleString("id-ID", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    const ringkas = escapeHtml(String(p.ringkas ?? ""));
    const aktivitas = escapeHtml(String(p.aktivitas ?? ""));
    return `
      <div style="font-family:var(--font-sans),sans-serif;line-height:1.45;">
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:4px;">
          <span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${warna};flex-shrink:0;"></span>
          <strong style="font-size:13px;color:#072c47;">Potensi Wisata: ${kelas}</strong>
        </div>
        <div style="font-size:11px;font-weight:600;color:#146795;margin-bottom:5px;">
          Luas Zona: ${luasHa} Ha
        </div>
        <p style="margin:0 0 5px;font-size:11.5px;color:#0b3d5f;">${ringkas}</p>
        <p style="margin:0;font-size:11px;color:#3f6b8d;"><b>Arahan aktivitas:</b> ${aktivitas}</p>
      </div>
    `;
  }, []);

  const zonaRingkasan = manifest?.vectors.ringkasan.zonaWisata ?? [];
  const totalLuasHa = zonaRingkasan.reduce((acc, z) => acc + z.luasHa, 0);

  const lihatAtraksi = (a: (typeof atraksiEnriched)[number]) => {
    setLayerState((s) => ({ ...s, showTitikWisata: true }));
    setSorotId(a.id);
    setFocus({ lat: a.lat, lon: a.lon, zoom: 16, seq: Date.now() });
    requestAnimationFrame(() => {
      document.getElementById("peta-zona-wisata")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const focusBathy = () => {
    setFocus({
      lat: LOSARI_SURVEY_BATHY_CENTER[0],
      lon: LOSARI_SURVEY_BATHY_CENTER[1],
      zoom: 16,
      seq: Date.now(),
    });
  };

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-7 px-4 py-7 md:px-6 md:py-9">
      {/* Kepala halaman */}
      <section className="flex flex-col gap-2">
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-reef-500/12 px-3 py-1 text-[11.5px] font-semibold text-reef-700 dark:text-reef-200">
          <Compass className="size-3.5" />
          Kawasan Pantai Losari · Perencanaan Pariwisata &amp; Batimetri
        </span>
        <h1 className="text-[23px] font-bold tracking-tight text-foreground md:text-[26px]">
          Zona Potensial Wisata
        </h1>
        <p className="max-w-3xl text-[13.5px] leading-relaxed text-muted-foreground">
          Peta zonasi tingkat potensi pengembangan wisata pesisir (kelas <b>Tinggi</b>, <b>Sedang</b>,
          dan <b>Rendah</b>), lapisan <b>batimetri kedalaman perairan (datum LLWS)</b>, serta{" "}
          <b>{atraksiEnriched.length} destinasi wisata</b> lengkap dengan foto dan informasi singkat.
          Arahkan kursor (<i>hover</i>) untuk tooltip cepat, atau <b>klik titik destinasi</b> untuk
          membuka popup foto &amp; detail.
        </p>
      </section>

      {/* Kartu ringkasan luas 3 kelas */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {zonaRingkasan.map((z) => {
          const pct = totalLuasHa > 0 ? Math.round((z.luasHa / totalLuasHa) * 100) : 0;
          return (
            <button
              key={z.kelas}
              type="button"
              onClick={() => setFilterKelas((prev) => (prev === z.kelas ? "Semua" : z.kelas))}
              className={cn(
                "pub-card pub-tile flex flex-col rounded-2xl p-4 text-left",
                filterKelas === z.kelas && "ring-2 ring-primary",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-[12.5px] font-bold text-foreground">
                  <span className="size-3 rounded-[4px]" style={{ backgroundColor: z.warna }} />
                  Potensi {z.kelas}
                </span>
                <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold text-muted-foreground tabular-nums">
                  {pct}%
                </span>
              </div>
              <p className="mt-2.5 text-[24px] font-bold tracking-tight text-foreground tabular-nums">
                {z.luasHa.toLocaleString("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}{" "}
                <span className="text-[13px] font-medium text-muted-foreground">Ha</span>
              </p>
              <p className="mt-1 text-[11.5px] text-muted-foreground">
                Klik kartu untuk menyaring zona {z.kelas.toLowerCase()} di peta
              </p>
            </button>
          );
        })}

        <article className="pub-card flex flex-col justify-between rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-[12.5px] font-bold text-foreground">
              <Landmark className="size-4 text-ocean-600" />
              Destinasi Terdata
            </span>
            <span className="rounded-full bg-ocean-500/12 px-2 py-0.5 text-[11px] font-semibold text-ocean-700 dark:text-ocean-200">
              Berfoto
            </span>
          </div>
          <p className="mt-2.5 text-[24px] font-bold tracking-tight text-foreground tabular-nums">
            {atraksiEnriched.length}{" "}
            <span className="text-[13px] font-medium text-muted-foreground">titik</span>
          </p>
          <p className="mt-1 text-[11.5px] text-muted-foreground">
            Museum, monumen, taman patung, dan karya seni pesisir
          </p>
        </article>
      </section>

      {/* Peta Zona Potensial Wisata + Layer Batimetri + Legenda Terpadu */}
      <section id="peta-zona-wisata" className="pub-card scroll-mt-24 flex flex-col gap-3 rounded-2xl p-4 md:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-[16px] font-bold text-foreground">
              <Layers className="size-4.5 text-primary" />
              Peta Zonasi Wisata, Destinasi, &amp; Batimetri
            </h2>
            <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-muted-foreground">
              <MousePointerClick className="size-3.5 text-primary" />
              Hover untuk tooltip zona; klik titik destinasi untuk popup foto &amp; klik angka kedalaman untuk detail koordinat.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(["Semua", "Tinggi", "Sedang", "Rendah"] as FilterKelas[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilterKelas(k)}
                className={cn(
                  "rounded-xl border px-3 py-1.5 text-[12px] font-semibold transition-colors",
                  filterKelas === k
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                {k === "Semua" ? "Semua Zona" : `Potensi ${k}`}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setLayerState((s) => ({ ...s, showTitikWisata: !s.showTitikWisata }))}
              className={cn(
                "rounded-xl border px-3 py-1.5 text-[12px] font-semibold transition-colors",
                layerState.showTitikWisata
                  ? "border-reef-600 bg-reef-600 text-white"
                  : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              {layerState.showTitikWisata ? "Titik Destinasi: Aktif" : "Titik Destinasi: Sembunyi"}
            </button>
          </div>
        </div>

        {/* Panel Layer Terpadu (4.3) + Peta */}
        <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
          <MapLayerPanel
            menuId="wisata"
            state={layerState}
            onChange={setLayerState}
            onFocusBathymetry={focusBathy}
          />

          <LosariMapNoSsr
            height="540px"
            rasters={mapRasters}
            geojson={filteredGeo}
            geojsonKey={`wisata-${filterKelas}-${Math.round(layerState.zonaWisataOpacity * 100)}`}
            geojsonStyle={geojsonStyle}
            geojsonHoverTooltip={geojsonHoverTooltip}
            extraGeojsons={extraGeojsons}
            bathymetry={bathyControlState}
            portSuitability={{
              enabled: layerState.showPortSuitability,
              ukcPct: layerState.ukcPct,
              opacity: layerState.portSuitabilityOpacity,
            }}
            markers={markers}
            focus={focus}
            bottomRightSlot={
              layerState.showZonaWisata ||
              layerState.showTitikWisata ||
              bathyControlState.enabled ||
              layerState.showPortSuitability ? (
                <div className="max-h-[290px] overflow-y-auto rounded-xl border border-border/80 bg-white/95 p-3 shadow-md backdrop-blur-sm dark:bg-ocean-900/95">
                  {layerState.showZonaWisata || layerState.showTitikWisata ? (
                    <>
                      <div className="flex items-center justify-between gap-1.5">
                        <p className="text-[10px] font-bold tracking-wide text-muted-foreground uppercase">
                          Legenda Zona Wisata
                        </p>
                        <DataStatusPill status="olahan" />
                      </div>
                      <div className="mt-1.5 flex flex-col gap-1 text-[11px] text-foreground">
                        {layerState.showZonaWisata
                          ? zonaRingkasan.map((z) => (
                              <span key={z.kelas} className="flex items-center gap-2">
                                <span
                                  className="h-2.5 w-3.5 rounded-[3px]"
                                  style={{ backgroundColor: z.warna }}
                                />
                                Potensi {z.kelas} ({z.luasHa.toLocaleString("id-ID")} Ha)
                              </span>
                            ))
                          : null}
                        {layerState.showTitikWisata ? (
                          <div className="mt-1 flex flex-col gap-1 border-t border-border/50 pt-1">
                            <span className="flex items-center gap-2">
                              <span className="size-2.5 rounded-full bg-[#0f507a]" /> Museum (
                              {atraksiEnriched.filter((a) => a.tourism === "museum").length} titik)
                            </span>
                            <span className="flex items-center gap-2">
                              <span className="size-2.5 rounded-full bg-[#7c3aed]" /> Destinasi &amp;
                              Karya Seni (
                              {atraksiEnriched.filter((a) => a.tourism !== "museum").length} titik)
                            </span>
                          </div>
                        ) : null}
                      </div>
                    </>
                  ) : null}

                  {layerState.showPortSuitability ? (
                    <PortSuitabilityLegendSection
                      compact
                      ukcPct={layerState.ukcPct}
                      dividerTop={layerState.showZonaWisata || layerState.showTitikWisata}
                    />
                  ) : null}

                  {bathyControlState.enabled ? (
                    <BathymetryLegendSection
                      compact
                      dividerTop={
                        layerState.showZonaWisata ||
                        layerState.showTitikWisata ||
                        layerState.showPortSuitability
                      }
                      showShading={layerState.showDepthShading}
                      showContours={layerState.showContours}
                      showSoundings={layerState.showSoundings}
                    />
                  ) : null}
                </div>
              ) : null
            }
          />
        </div>
      </section>

      {/* Penjelasan detail 3 kelas zona */}
      <section className="flex flex-col gap-3">
        <h2 className="text-[18px] font-bold text-foreground">Penjelasan Kelas Potensi Wisata</h2>
        <div className="grid gap-4 lg:grid-cols-3">
          {zonaRingkasan.map((z) => (
            <article key={z.kelas} className="pub-card flex flex-col gap-2.5 rounded-2xl p-5">
              <div className="flex items-center justify-between gap-2">
                <span
                  className="rounded-full px-3 py-1 text-[11.5px] font-bold text-white"
                  style={{ backgroundColor: z.warna }}
                >
                  Potensi {z.kelas}
                </span>
                <span className="font-mono text-[12px] font-semibold text-muted-foreground">
                  {z.luasHa.toLocaleString("id-ID")} Ha ({z.luasKm2} km²)
                </span>
              </div>
              <p className="text-[13px] leading-relaxed text-foreground/90">{z.ringkas}</p>
              <div className="mt-auto rounded-xl bg-secondary/70 p-3 text-[12px] leading-relaxed text-muted-foreground">
                <b className="text-foreground">Arahan pemanfaatan:</b> {z.aktivitas}
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Daftar 8 destinasi wisata lengkap dengan FOTO & info singkat */}
      <section className="flex flex-col gap-3">
        <div>
          <h2 className="text-[18px] font-bold text-foreground">
            Sebaran {atraksiEnriched.length} Destinasi Wisata Kawasan Pantai Losari
          </h2>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            Setiap destinasi dilengkapi dokumentasi foto dan informasi singkat. Klik <b>Lihat di Peta</b>{" "}
            untuk menyorot lokasinya lalu klik penanda pada peta untuk membuka popup detail.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {atraksiEnriched.map((a) => {
            const isMuseum = a.tourism === "museum";
            return (
              <article
                key={a.id}
                className={cn(
                  "pub-card flex flex-col justify-between overflow-hidden rounded-2xl",
                  sorotId === a.id && "ring-2 ring-primary",
                )}
              >
                <div>
                  {/* Foto destinasi (object-cover agar potret maupun lanskap rapi) */}
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-secondary">
                    {a.thumbnail || a.photo ? (
                      <img
                        src={a.thumbnail || a.photo || ""}
                        alt={a.alt}
                        loading="lazy"
                        decoding="async"
                        className="size-full object-cover transition-transform duration-300 hover:scale-105"
                      />
                    ) : (
                      <div className="flex size-full flex-col items-center justify-center gap-1 text-muted-foreground/70">
                        <ImageOff className="size-6" />
                        <span className="text-[11px]">Foto belum tersedia</span>
                      </div>
                    )}
                    <span
                      className={cn(
                        "absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold text-white shadow-sm",
                        isMuseum ? "bg-[#0f507a]/92" : "bg-[#7c3aed]/92",
                      )}
                    >
                      {isMuseum ? <Landmark className="size-3" /> : <Palette className="size-3" />}
                      {a.displayCategory}
                    </span>
                  </div>

                  <div className="p-4 pb-2">
                    <h3 className="text-[14px] font-bold leading-snug text-foreground">
                      {a.displayTitle}
                    </h3>
                    <p className="mt-1.5 text-[12px] leading-relaxed text-muted-foreground">
                      {a.displayDescription}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col gap-2 border-t border-border/60 p-4 pt-2.5">
                  <span className="font-mono text-[10.5px] text-muted-foreground">
                    {Math.abs(a.lat).toFixed(5)}° LS, {a.lon.toFixed(5)}° BT
                  </span>
                  <button
                    type="button"
                    onClick={() => lihatAtraksi(a)}
                    className="flex h-8.5 w-full items-center justify-center gap-1.5 rounded-xl border border-border text-[12px] font-semibold text-primary transition-colors hover:bg-secondary"
                  >
                    <MapPin className="size-3.5" />
                    Lihat di Peta
                  </button>
                </div>
              </article>
            );
          })}
        </div>

        <div className="mt-1 flex items-start gap-2 rounded-xl border border-info/25 bg-info/8 p-3.5 text-[12px] leading-relaxed text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0 text-info" />
          <p>
            Pengembangan kawasan wisata tetap perlu memperhatikan batas sempadan pantai, kondisi
            kedalaman perairan (batimetri), dan tingkat kerawanan bencana pada menu{" "}
            <button
              type="button"
              onClick={() => onNavigate("pub-mitigasi")}
              className="font-semibold text-primary underline underline-offset-2"
            >
              Mitigasi Bencana
            </button>
            .
          </p>
        </div>
      </section>
    </div>
  );
}
