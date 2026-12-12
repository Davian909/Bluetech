"use client";

/**
 * Menu baru KESESUAIAN PELABUHAN (Spesifikasi 4.2):
 *  - Judul: "Kesesuaian Perairan untuk Pelabuhan"
 *  - Subjudul: "Analisis awal kedalaman perairan terhadap kelas kapal"
 *  - Klasifikasi deterministik berbasis DRAFT KAPAL + GROSS UKC (10% / 15% / 20%), BUKAN GT.
 *  - Memakai 1 Panel Layer Terpadu (4.3) + layer batimetri bersama gaya Peta Laut.
 *  - Query klik peta: kedalaman (LLWS), kategori, kelas kapal yg dilayani, kedalaman minimum
 *    (draft + UKC), jarak ke sounding Excel terdekat (tingkat keyakinan), penanganan area
 *    darat/kering/di luar cakupan survei, serta penafian wajib.
 *  - Tanpa fitur rute/koridor dan tidak memakai istilah "jalur" / "alur-pelayaran" di antarmuka.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import type L from "leaflet";
import {
  AlertTriangle,
  Anchor,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Crosshair,
  Eye,
  Info,
  MousePointerClick,
  Ship,
  Waves,
} from "lucide-react";
import type { MenuKey } from "@/lib/bluetech-data";
import {
  fetchManifest,
  fetchZonaMitigasi,
  fetchZonaWisata,
  LOSARI_SURVEY_BATHY_CENTER,
  resolveDestinationVisual,
  type AtraksiItem,
  type LosariManifest,
} from "@/lib/losari-data";
import {
  fetchBathySoundings,
  fmtDecimalChart,
  fmtDmsPairChart,
  type BathymetryControlState,
  type SoundingTuple,
} from "@/lib/batimetri-data";
import {
  classDepthRangeLabel,
  fetchPortSuitabilityData,
  PORT_CHART_DATUM,
  PORT_CHART_DATUM_FULL,
  PORT_SUITABILITY_CLASSES,
  PORT_SUITABILITY_DISCLAIMER,
  queryPortSuitabilityAtPoint,
  requiredDepthM,
  UKC_SCENARIO_LIST,
  UKC_SCENARIOS,
  type PortClickQueryResult,
  type PortSuitabilityGridData,
  type UkcScenarioKey,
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
  loadStoredLayerState,
  MapLayerPanel,
  PUBLIC_HAZARD_OPTIONS,
  type UnifiedMapLayerState,
} from "./map-layer-panel";
import { cn } from "@/lib/utils";

/** Kartu info hasil klik titik Kesesuaian Pelabuhan (reusable di menu Pelabuhan & Peta Interaktif). */
export function PortClickInfoCard({
  result,
  onOpenPelabuhan,
}: {
  result: PortClickQueryResult | null;
  /** Jika disediakan (mis. dari Peta Interaktif), tampilkan tombol pintas ke menu Kesesuaian Pelabuhan */
  onOpenPelabuhan?: () => void;
}) {
  if (!result) {
    return (
      <div className="pub-card flex flex-col items-center justify-center gap-2 rounded-2xl border-dashed p-5 text-center">
        <MousePointerClick className="size-6 text-primary" />
        <p className="text-[13.5px] font-bold text-foreground">
          Klik titik mana saja pada peta untuk cek kesesuaian pelabuhan
        </p>
        <p className="max-w-xl text-[12px] leading-relaxed text-muted-foreground">
          Hasil klik akan menampilkan kedalaman perairan terhadap datum <b>{PORT_CHART_DATUM}</b>,
          kategori kesesuaian, kelas kapal yang dilayani berdasarkan <b>draft + UKC</b>, serta jarak
          ke titik pengukuran USV terdekat.
        </p>
      </div>
    );
  }

  return (
    <div className="pub-card flex flex-col gap-3 rounded-2xl p-4 md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/70 pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold text-ocean-950"
              style={{
                backgroundColor: result.zone?.color ?? "#e2e8f0",
              }}
            >
              <Ship className="size-3.5" />
              {result.status === "outside_coverage"
                ? "Di Luar Cakupan Survei"
                : result.status === "no_data"
                  ? "Data Tidak Tersedia"
                  : result.zone?.category ?? "—"}
            </span>
            <span className="rounded-full bg-ocean-500/12 px-2 py-0.5 text-[10.5px] font-semibold text-ocean-700 dark:text-ocean-200">
              UKC {result.ukcPct}% · Datum {PORT_CHART_DATUM}
            </span>
          </div>
          <p className="mt-1.5 text-[13px] font-medium text-foreground">{result.message}</p>
        </div>

        <div className="flex flex-col items-end gap-1.5">
          <div className="rounded-lg bg-secondary/75 px-2.5 py-1 text-right font-mono text-[10.5px] text-foreground">
            <div>{fmtDecimalChart(result.lat, result.lon)}</div>
            <div className="text-muted-foreground">{fmtDmsPairChart(result.lat, result.lon)}</div>
          </div>
          {onOpenPelabuhan ? (
            <button
              type="button"
              onClick={onOpenPelabuhan}
              className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground transition-opacity hover:opacity-92"
            >
              Buka di Kesesuaian Pelabuhan
              <ChevronRight className="size-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Ringkasan metrik klik */}
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border/70 bg-secondary/35 p-3">
          <p className="text-[10.5px] font-semibold text-muted-foreground">
            Kedalaman ({PORT_CHART_DATUM})
          </p>
          <p className="mt-0.5 font-mono text-[18px] font-bold text-foreground">
            {result.depthLlwsM !== null
              ? result.depthLlwsM <= 0
                ? `+${Math.abs(result.depthLlwsM).toFixed(2)} m`
                : `${result.depthLlwsM.toFixed(2)} m`
              : "—"}
          </p>
          <p className="text-[10.5px] text-muted-foreground">
            {result.status === "drying" ? "Di atas muka surut LLWS" : "Di bawah datum LLWS"}
          </p>
        </div>

        <div className="rounded-xl border border-border/70 bg-secondary/35 p-3">
          <p className="text-[10.5px] font-semibold text-muted-foreground">
            Draft Maks. Terlayani (UKC {result.ukcPct}%)
          </p>
          <p className="mt-0.5 font-mono text-[18px] font-bold text-primary">
            {result.status === "water" ? `${result.maxDraftM.toFixed(2)} m` : "—"}
          </p>
          <p className="text-[10.5px] text-muted-foreground">
            {result.status === "water"
              ? `Kedalaman min. kelas: ${result.minRequiredDepthM.toFixed(2)} m`
              : "Tidak memenuhi syarat operasi"}
          </p>
        </div>

        <div className="rounded-xl border border-border/70 bg-secondary/35 p-3">
          <p className="text-[10.5px] font-semibold text-muted-foreground">
            Jarak Sounding USV Terdekat
          </p>
          <p className="mt-0.5 font-mono text-[18px] font-bold text-foreground">
            {result.nearestSounding ? `${result.nearestSounding.distanceM.toFixed(1)} m` : "—"}
          </p>
          <p className="text-[10.5px] text-muted-foreground">
            {result.nearestSounding
              ? `Keyakinan: ${result.nearestSounding.confidence} (${result.nearestSounding.qcLabel})`
              : "Tidak ada titik terdekat"}
          </p>
        </div>

        <div className="rounded-xl border border-border/70 bg-secondary/35 p-3">
          <p className="text-[10.5px] font-semibold text-muted-foreground">
            Perkiraan GT (Indikatif, Belum Bersumber)
          </p>
          <p className="mt-0.5 text-[12.5px] font-bold text-foreground">
            {result.status === "water" && result.zone ? result.zone.gtInfo : "—"}
          </p>
          <p className="text-[10px] text-muted-foreground">
            Hanya ilustrasi kasar — klasifikasi ditentukan oleh draft + UKC, bukan GT
          </p>
        </div>
      </div>

      {/* Daftar kelas kapal yang dilayani pada titik klik */}
      {result.status === "water" && result.servedClasses.length > 0 ? (
        <div className="rounded-xl border border-border/70 bg-card/70 p-3">
          <p className="text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
            Rekomendasi Kelas Kapal yang Dapat Dilayani (Draft + UKC {result.ukcPct}%)
          </p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {result.servedClasses.map((cls) => (
              <div
                key={cls.id}
                className="flex items-start gap-2 rounded-lg border border-border/60 bg-secondary/35 p-2.5 text-[11.5px]"
              >
                <span
                  className="mt-1 size-2.5 shrink-0 rounded-full border border-black/15"
                  style={{ backgroundColor: cls.color }}
                />
                <div className="min-w-0">
                  <p className="font-bold text-foreground">
                    {cls.shortCategory} ({cls.draftRangeLabel})
                  </p>
                  <p className="text-[11px] text-muted-foreground">{cls.shipExamples}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Penafian wajib */}
      <p className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] leading-relaxed text-amber-950 dark:text-amber-200">
        <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-300" />
        <span>
          <b>Penafian:</b> {result.disclaimer}.
        </span>
      </p>
    </div>
  );
}

const SURVEY_AREA_BOUNDS: [[number, number], [number, number]] = [
  [-5.141743, 119.40168],
  [-5.138477, 119.404962],
];

const SURVEY_OUTLINE = {
  bounds: SURVEY_AREA_BOUNDS,
  label: "Area survei",
};

export function PublicPelabuhan({ onNavigate }: { onNavigate: (key: MenuKey) => void }) {
  const [manifest, setManifest] = useState<LosariManifest | null>(null);
  const [grid, setGrid] = useState<PortSuitabilityGridData | null>(null);
  const [soundings, setSoundings] = useState<SoundingTuple[]>([]);
  const [zonaWisataGeo, setZonaWisataGeo] = useState<GeoJSON.FeatureCollection | null>(null);
  const [zonaMitigasiGeo, setZonaMitigasiGeo] = useState<GeoJSON.FeatureCollection | null>(null);
  const [atraksiList, setAtraksiList] = useState<AtraksiItem[]>([]);
  const [visibleDatasetSlugs, setVisibleDatasetSlugs] = useState<Set<string> | null>(null);
  const [portAdminNote, setPortAdminNote] = useState<string>("");
  const [loadingMsg, setLoadingMsg] = useState<string | null>("Memuat grid kesesuaian pelabuhan...");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [basemap, setBasemap] = useState<LosariBasemap>("nautical");
  const [layerState, setLayerState] = useState<UnifiedMapLayerState>(() =>
    loadStoredLayerState("pelabuhan"),
  );
  const [focus, setFocus] = useState<{ lat: number; lon: number; zoom?: number; seq: number } | null>(
    null,
  );
  const [clickedCoord, setClickedCoord] = useState<{ lat: number; lon: number } | null>(null);
  const [metodeOpen, setMetodeOpen] = useState(false);

  // Muat data inti kesesuaian, soundings, atraksi live (/api/attractions), dataset publik, & acuan UKC Admin
  useEffect(() => {
    let mounted = true;
    Promise.all([
      fetchPortSuitabilityData(),
      fetchBathySoundings(),
      fetchManifest(),
      fetch("/api/attractions", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch("/api/datasets?public=1", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch("/api/settings/public", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ])
      .then(([g, snd, m, attrResp, dsResp, pubSet]) => {
        if (!mounted) return;
        setGrid(g);
        setSoundings(snd.allPoints ?? snd.levels.z18);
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
        if (Array.isArray(dsResp?.items)) {
          setVisibleDatasetSlugs(
            new Set(dsResp.items.map((d: { slug: string }) => d.slug)),
          );
        }
        if (pubSet && typeof pubSet.portAdminNote === "string") {
          setPortAdminNote(pubSet.portAdminNote);
        }
        if (
          pubSet &&
          (pubSet.portDefaultUkc === 10 ||
            pubSet.portDefaultUkc === 15 ||
            pubSet.portDefaultUkc === 20)
        ) {
          try {
            const hasSessionChoice = Boolean(
              window.sessionStorage.getItem("bluetech-layer-pelabuhan-v1"),
            );
            if (!hasSessionChoice) {
              setLayerState((prev) => ({ ...prev, ukcPct: pubSet.portDefaultUkc }));
            }
          } catch {}
        }
        setLoadingMsg(null);
      })
      .catch((e) => {
        if (mounted) {
          setErrorMsg(e instanceof Error ? e.message : "Gagal memuat data kesesuaian pelabuhan.");
          setLoadingMsg(null);
        }
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Lazy-load poligon zona wisata / mitigasi hanya jika pengguna mengaktifkannya di panel layer
  useEffect(() => {
    if (!layerState.showZonaWisata || zonaWisataGeo) return;
    let active = true;
    fetchZonaWisata()
      .then((z) => {
        if (active) setZonaWisataGeo(z);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [layerState.showZonaWisata, zonaWisataGeo]);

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

  const ukcPct: UkcScenarioKey = layerState.ukcPct;
  const currentScenarioMeta = UKC_SCENARIOS[ukcPct];

  const clickResult = useMemo<PortClickQueryResult | null>(() => {
    if (!clickedCoord) return null;
    return queryPortSuitabilityAtPoint(
      clickedCoord.lat,
      clickedCoord.lon,
      grid,
      soundings,
      ukcPct,
    );
  }, [clickedCoord, grid, soundings, ukcPct]);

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

  // Lazy raster overlay (Bahaya dropdown + Potensi Wisata Lanjutan — hormati toggle Tampil Publik dari Admin)
  const mapRasters = useMemo<LosariRasterOverlay[]>(() => {
    if (!manifest) return [];
    const out: LosariRasterOverlay[] = [];
    const allowed = (id: string) => !visibleDatasetSlugs || visibleDatasetSlugs.has(id);
    if (layerState.showHazard && allowed(layerState.hazardId)) {
      const r = manifest.rasters.find((x) => x.id === layerState.hazardId);
      if (r) {
        out.push({
          id: r.id,
          url: r.url,
          bounds: r.bounds,
          opacity: layerState.hazardOpacity,
          zIndex: 210,
        });
      }
    }
    if (layerState.showPotensiWisataRaster && allowed("potensi_wisata")) {
      const r = manifest.rasters.find((x) => x.id === "potensi_wisata");
      if (r) {
        out.push({
          id: r.id,
          url: r.url,
          bounds: r.bounds,
          opacity: layerState.potensiWisataRasterOpacity,
          zIndex: 220,
        });
      }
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
    const out: LosariGeoJsonLayer[] = [];
    if (layerState.showZonaWisata && zonaWisataGeo) {
      out.push({
        id: "pel-zona-wisata",
        data: zonaWisataGeo,
        style: (f?: GeoJSON.Feature): L.PathOptions => {
          const warna = (f?.properties?.warna as string) || "#0ea5e9";
          return {
            color: warna,
            fillColor: warna,
            weight: 1.5,
            opacity: 0.9,
            fillOpacity: layerState.zonaWisataOpacity,
          };
        },
      });
    }
    if (layerState.showZonaMitigasi && zonaMitigasiGeo) {
      out.push({
        id: "pel-zona-mitigasi",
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
    if (!layerState.showTitikWisata) return [];
    return atraksiList.map((a) => {
      const vis = resolveDestinationVisual(a);
      return {
        id: `pel-attr-${a.id}`,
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
      };
    });
  }, [layerState.showTitikWisata, atraksiList]);

  const handleMapClick = useCallback((lat: number, lon: number) => {
    setClickedCoord({ lat, lon });
  }, []);

  const focusSurvey = useCallback(() => {
    setFocus({
      lat: LOSARI_SURVEY_BATHY_CENTER[0],
      lon: LOSARI_SURVEY_BATHY_CENTER[1],
      zoom: 17,
      seq: Date.now(),
    });
  }, []);

  const hasLegend =
    layerState.showPortSuitability ||
    layerState.showDepthShading ||
    layerState.showContours ||
    layerState.showSoundings ||
    layerState.showHazard ||
    layerState.showZonaWisata ||
    layerState.showZonaMitigasi;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-7 md:px-6 md:py-9">
      {/* Kepala halaman (sesuai spesifikasi 4.2) */}
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-ocean-500/12 px-3 py-1 text-[11.5px] font-semibold text-ocean-700 dark:text-ocean-200">
              <Anchor className="size-3.5" />
              Kawasan Pantai Losari · Datum Vertikal {PORT_CHART_DATUM}
            </span>
            <h1 className="mt-2 text-[23px] font-bold tracking-tight text-foreground md:text-[27px]">
              Kesesuaian Perairan untuk Pelabuhan
            </h1>
            <p className="mt-0.5 text-[14px] font-medium text-primary">
              Analisis awal kedalaman perairan terhadap kelas kapal
            </p>
          </div>

          {/* Pemilih basemap cepat */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: "nautical", label: "Mode Peta Laut" },
                { id: "satelit", label: "Satelit (Esri)" },
                { id: "standard", label: "Peta Jalan (OSM)" },
              ] as const
            ).map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setBasemap(b.id)}
                className={cn(
                  "rounded-xl border px-3 py-1.5 text-[12px] font-semibold transition-colors",
                  basemap === b.id
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                {b.label}
              </button>
            ))}
            <button
              type="button"
              onClick={focusSurvey}
              className="inline-flex items-center gap-1.5 rounded-xl border border-primary/35 bg-primary/10 px-3 py-1.5 text-[12px] font-semibold text-primary hover:bg-primary/18"
            >
              <Crosshair className="size-3.5" />
              Zoom Area Survei
            </button>
          </div>
        </div>

        <p className="max-w-3xl text-[13px] leading-relaxed text-muted-foreground">
          Klasifikasi zona menggunakan aturan keselamatan lunas deterministik{" "}
          <b className="font-mono text-foreground">Kedalaman ({PORT_CHART_DATUM}) ≥ Draft × (1 + UKC)</b>{" "}
          dari data batimetri survei USV (8.909 titik) dan DEM 0,1 m (PT. Indonav Tech). Parameter{" "}
          <b>GT</b> hanya ditampilkan sebagai informasi tambahan (indikatif, belum bersumber) — bukan dasar penentuan kelas.
        </p>

        {portAdminNote ? (
          <div className="flex items-start gap-2 rounded-xl border border-ocean-500/25 bg-ocean-500/8 px-3.5 py-2.5 text-[12px] leading-relaxed text-foreground/90">
            <Info className="mt-0.5 size-4 shrink-0 text-ocean-600 dark:text-ocean-300" />
            <p>
              <b>Catatan Pengelola:</b> {portAdminNote}
            </p>
          </div>
        ) : null}

        {/* Pemilih Skenario Gross UKC (10% / 15% / 20%) */}
        <div className="pub-card grid gap-3 rounded-2xl p-4 md:grid-cols-3">
          {UKC_SCENARIO_LIST.map((sc) => {
            const active = ukcPct === sc.pct;
            const stats = grid?.scenarios[String(sc.pct) as "10" | "15" | "20"];
            const deepArea = stats?.classes.find((c) => c.id === "cukup_dalam");
            const medArea = stats?.classes.find((c) => c.id === "sedang");
            return (
              <button
                key={sc.pct}
                type="button"
                onClick={() =>
                  setLayerState((prev) => ({
                    ...prev,
                    ukcPct: sc.pct,
                    showPortSuitability: true,
                  }))
                }
                className={cn(
                  "flex flex-col rounded-xl border p-3.5 text-left transition-all",
                  active
                    ? "border-primary bg-primary/[0.07] ring-2 ring-primary/35"
                    : "border-border/80 bg-card/70 hover:border-primary/40",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-bold text-foreground">{sc.label}</span>
                  {sc.pct === 15 ? (
                    <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-bold text-primary">
                      Default
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 text-[11.5px] leading-snug text-muted-foreground">
                  {sc.condition}
                </p>
                {stats ? (
                  <div className="mt-2.5 flex flex-wrap gap-2 border-t border-border/60 pt-2 font-mono text-[10.5px]">
                    <span className="rounded bg-[#10b981]/15 px-1.5 py-0.5 font-semibold text-foreground">
                      Cukup Dalam: {deepArea?.areaHa ?? 0} Ha ({deepArea?.pct ?? 0}%)
                    </span>
                    <span className="rounded bg-[#60a5fa]/15 px-1.5 py-0.5 font-semibold text-foreground">
                      Sedang: {medArea?.areaHa ?? 0} Ha ({medArea?.pct ?? 0}%)
                    </span>
                  </div>
                ) : null}
              </button>
            );
          })}
        </div>
      </section>

      {/* Workbench Peta: Panel Layer Terpadu (4.3) + Kanvas Peta */}
      <section className="grid gap-5 lg:grid-cols-[335px_1fr]">
        <MapLayerPanel
          menuId="pelabuhan"
          state={layerState}
          onChange={setLayerState}
          onFocusBathymetry={focusSurvey}
          loadingHint={loadingMsg}
          errorHint={errorMsg}
        />

        <div className="flex flex-col gap-4">
          <div className="pub-card overflow-hidden rounded-2xl p-3">
            <p className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1 text-[12px] font-medium text-muted-foreground">
              <span>Cakupan survei: 365 x 360 m di depan Anjungan Pantai Losari</span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-ocean-800 dark:text-ocean-200">
                <span className="inline-block h-2.5 w-4 rounded-[2px] border-[1.5px] border-dashed border-[#0b3d5f]" />
                Batas Area Survei
              </span>
            </p>
            <LosariMapNoSsr
              height="560px"
              basemap={basemap}
              onBasemapChange={setBasemap}
              rasters={mapRasters}
              bathymetry={bathyControlState}
              portSuitability={{
                enabled: layerState.showPortSuitability,
                ukcPct,
                opacity: layerState.portSuitabilityOpacity,
              }}
              extraGeojsons={extraGeojsons}
              markers={markers}
              focus={focus}
              fitBounds={SURVEY_AREA_BOUNDS}
              fitMaxZoom={18}
              surveyOutline={SURVEY_OUTLINE}
              pickedPoint={clickedCoord}
              onMapClick={handleMapClick}
              bottomRightSlot={
                hasLegend ? (
                  <div className="max-h-[280px] overflow-y-auto rounded-xl border border-border/80 bg-white/95 p-3 shadow-md backdrop-blur-sm dark:bg-ocean-900/95">
                    <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wide text-muted-foreground uppercase">
                      <Eye className="size-3.5 text-primary" />
                      Legenda Aktif
                    </p>
                    <div className="mt-1.5 flex flex-col gap-2">
                      {layerState.showPortSuitability ? (
                        <PortSuitabilityLegendSection compact ukcPct={ukcPct} />
                      ) : null}

                      {bathyControlState.enabled ? (
                        <BathymetryLegendSection
                          compact
                          dividerTop={layerState.showPortSuitability}
                          showShading={layerState.showDepthShading}
                          showContours={layerState.showContours}
                          showSoundings={layerState.showSoundings}
                        />
                      ) : null}

                      {layerState.showHazard ? (
                        <div className="border-t border-border/60 pt-1.5 text-[10.5px]">
                          <p className="font-bold text-foreground">
                            Bahaya:{" "}
                            {PUBLIC_HAZARD_OPTIONS.find((o) => o.id === layerState.hazardId)?.label}
                          </p>
                        </div>
                      ) : null}

                      {layerState.showZonaWisata ? (
                        <div className="border-t border-border/60 pt-1.5 text-[10.5px] text-foreground">
                          Poligon Zona Potensial Wisata (Olahan)
                        </div>
                      ) : null}

                      {layerState.showZonaMitigasi ? (
                        <div className="border-t border-border/60 pt-1.5 text-[10.5px] text-foreground">
                          Poligon Zona Mitigasi &amp; Sempadan (Olahan)
                        </div>
                      ) : null}
                    </div>
                  </div>
                ) : null
              }
            />
          </div>

          {/* Panel info klik titik */}
          <PortClickInfoCard result={clickResult} />
        </div>
      </section>

      {/* Tabel Rekomendasi Kelas Kapal & Perbandingan 3 Skenario UKC */}
      <section className="pub-card flex flex-col gap-4 rounded-2xl p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-[17px] font-bold text-foreground">
              <Waves className="size-4.5 text-primary" />
              Matriks Kelas Kapal &amp; Sensitivitas Skenario UKC (10% · 15% · 20%)
            </h2>
            <p className="mt-0.5 text-[12.5px] text-muted-foreground">
              Seluruh ambang dibaca dari konfigurasi tunggal{" "}
              <code className="rounded bg-secondary px-1 py-0.5 text-[11px]">
                src/lib/kesesuaian-pelabuhan.ts
              </code>{" "}
              terhadap datum vertikal <b>{PORT_CHART_DATUM_FULL}</b>.
            </p>
          </div>
          <span className="rounded-full bg-secondary px-3 py-1 font-mono text-[11.5px] font-semibold text-foreground">
            Luas DEM valid: {grid?.totalValidAreaHa ?? 8.14} Ha
          </span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-border/75">
          <table className="w-full border-collapse text-left text-[12px]">
            <thead className="bg-secondary/75 text-[11px] text-muted-foreground">
              <tr>
                <th className="px-3.5 py-2.5 font-semibold">Kategori Zona</th>
                <th className="px-3.5 py-2.5 font-semibold">Rentang Draft</th>
                <th className="px-3.5 py-2.5 font-semibold">Syarat Kedalaman (UKC {ukcPct}%)</th>
                <th className="px-3.5 py-2.5 font-semibold">Contoh Jenis Kapal &amp; GT (Indikatif, Belum Bersumber)</th>
                <th className="px-3.5 py-2.5 font-semibold">Luas UKC 10% / 15% / 20%</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {PORT_SUITABILITY_CLASSES.map((cls) => {
                const s10 = grid?.scenarios["10"].classes.find((c) => c.id === cls.id);
                const s15 = grid?.scenarios["15"].classes.find((c) => c.id === cls.id);
                const s20 = grid?.scenarios["20"].classes.find((c) => c.id === cls.id);
                return (
                  <tr key={cls.id} className="hover:bg-secondary/35">
                    <td className="px-3.5 py-2.5 font-semibold text-foreground">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="size-3 shrink-0 rounded-[3px] border border-black/15"
                          style={{ backgroundColor: cls.color }}
                        />
                        {cls.category}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-[11.5px] text-foreground">
                      {cls.draftRangeLabel}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-[11.5px] font-semibold text-primary">
                      {classDepthRangeLabel(cls, ukcPct)}
                    </td>
                    <td className="px-3.5 py-2.5 text-muted-foreground">
                      <p className="text-foreground/90">{cls.shipExamples}</p>
                      <p className="mt-0.5 text-[10.5px] text-muted-foreground">{cls.gtInfo}</p>
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-[11px] whitespace-nowrap text-foreground">
                      {s10 && s15 && s20
                        ? `${s10.pct}% / ${s15.pct}% / ${s20.pct}%`
                        : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="rounded-xl border border-info/25 bg-info/8 p-3.5 text-[11.5px] leading-relaxed text-muted-foreground">
          <p className="flex items-start gap-2">
            <Info className="mt-0.5 size-4 shrink-0 text-info" />
            <span>
              <b>Rujukan skenario UKC {ukcPct}%:</b> {currentScenarioMeta.source}. Sebagai contoh
              kalibrasi: pada kedalaman <b>4,5 m</b> dengan UKC 15%, draft maksimum aman adalah{" "}
              <b>{(4.5 / 1.15).toFixed(2)} m</b>; pada kedalaman maksimum data Pantai Losari saat ini
              (<b>4,17 m {PORT_CHART_DATUM}</b>), draft maksimum aman adalah{" "}
              <b>{(4.17 / currentScenarioMeta.factor).toFixed(2)} m</b> (syarat kedalaman untuk draft
              3,0 m = <b>{requiredDepthM(3.0, ukcPct).toFixed(2)} m</b>).
            </span>
          </p>
        </div>

        {/* Penafian wajib */}
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-[12px] leading-relaxed text-amber-950 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-300" />
          <p>
            <b>Penafian:</b> {PORT_SUITABILITY_DISCLAIMER}.
          </p>
        </div>
      </section>

      {/* Versi ringkas lipat "Sumber Data & Metode" di dalam Kesesuaian Pelabuhan (Spek 5.3) */}
      <section className="pub-card overflow-hidden rounded-2xl">
        <button
          type="button"
          onClick={() => setMetodeOpen((v) => !v)}
          aria-expanded={metodeOpen}
          className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left"
        >
          <span className="flex items-center gap-2 text-[14.5px] font-bold text-foreground">
            <BookOpen className="size-4.5 text-primary" />
            Sumber Data &amp; Metode Ringkas (Kesesuaian Pelabuhan)
          </span>
          <ChevronDown
            className={cn(
              "size-4.5 text-muted-foreground transition-transform",
              metodeOpen && "rotate-180",
            )}
          />
        </button>
        {metodeOpen ? (
          <div className="flex flex-col gap-3 border-t border-border/70 px-5 py-4 text-[12.5px] leading-relaxed text-muted-foreground">
            <p>
              <b>Data utama:</b> Batimetri survei USV (8.909 titik, 7.113 QC=OK + 1.796 QC=CHECK)
              dan DEM 0,1 m dari <b>PT. Indonav Tech</b>, direferensikan ke datum vertikal{" "}
              <b>{PORT_CHART_DATUM_FULL}</b> (RMSE Excel vs DEM: 1,12 cm).
            </p>
            <p>
              <b>Metode klasifikasi:</b> Setiap sel 1 m DEM diklasifikasikan memakai aturan{" "}
              <code className="rounded bg-secondary px-1 py-0.5 text-[11px]">
                Kedalaman LLWS ≥ Draft × (1 + UKC)
              </code>{" "}
              dengan tiga skenario gross UKC (10%, 15%, 20%). Data pasang surut (21 Nov – 20 Des 2026,
              PT. Indonav Tech) belum digabungkan ke konversi kedalaman real-time karena offset
              datum LLWS–LAT dan makna kolom EST masih berstatus perlu verifikasi.
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11.5px]">
                Penanggung jawab: <b>Kelompok 3 Prokon Mahasiswa</b>
              </span>
              <button
                type="button"
                onClick={() => onNavigate("pub-sumber-data")}
                className="inline-flex items-center gap-1 rounded-lg border border-primary/40 bg-primary/10 px-3 py-1.5 text-[12px] font-semibold text-primary hover:bg-primary/18"
              >
                Buka Halaman Lengkap Sumber Data &amp; Metode
                <ChevronRight className="size-3.5" />
              </button>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
