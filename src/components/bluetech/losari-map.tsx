"use client";

/**
 * Komponen Peta WebGIS Kawasan Pantai Losari (Leaflet + react-leaflet).
 * Mendukung:
 *   - 3 Mode Basemap: Peta Jalan (OSM), Satelit Esri World Imagery, & Mode Peta Laut (Nautical Chart)
 *   - Banyak layer overlay raster PNG secara bersamaan (dengan kontrol opacity)
 *   - Layer Batimetri bersama (Shading DEM + Kontur 0,5 m + Single-Canvas Soundings USV multi-LOD)
 *   - Banyak layer poligon GeoJSON sekaligus dengan tooltip yang langsung muncul saat HOVER (sticky)
 *   - Marker titik atraksi/mitigasi dengan hover tooltip & popup klik kaya (foto, judul, info, koordinat)
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  GeoJSON as LeafletGeoJSON,
  ImageOverlay,
  MapContainer,
  Marker,
  Popup,
  Rectangle,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Compass, Crosshair, Globe, Minus, Plus } from "lucide-react";
import { LOSARI_BOUNDS, LOSARI_CENTER, LOSARI_DEFAULT_ZOOM } from "@/lib/losari-data";
import type { BathymetryControlState } from "@/lib/batimetri-data";
import type { UkcScenarioKey } from "@/lib/kesesuaian-pelabuhan";
import {
  BathymetryMapLayers,
  NauticalChartBackdropLayers,
  NauticalChartChromeOverlays,
  PortSuitabilityOverlayLayer,
} from "./bathymetry-layers";
import { DestinationCardContent } from "./destination-card";

export type LosariBasemap = "standard" | "satelit" | "nautical";

export interface LosariRasterOverlay {
  id: string;
  url: string;
  bounds: [[number, number], [number, number]];
  opacity: number;
  zIndex?: number;
}

export interface LosariGeoJsonLayer {
  id: string;
  data: GeoJSON.FeatureCollection;
  style?: (feature?: GeoJSON.Feature) => L.PathOptions;
  hoverTooltip?: (feature: GeoJSON.Feature) => string;
  onClick?: (feature: GeoJSON.Feature) => void;
}

export interface LosariPointMarker {
  id: string;
  lat: number;
  lon: number;
  title: string;
  category: string;
  description: string;
  longDescription?: string;
  color: string;
  glyph?: "museum" | "art" | "pin" | "shield";
  extra?: string | null;
  photo?: string | null;
  thumbnail?: string | null;
  photoAlt?: string | null;
  credit?: string | null;
  dataStatus?: "asli" | "olahan" | "simulasi";
}

export interface LosariMapProps {
  height?: string;
  basemap?: LosariBasemap;
  onBasemapChange?: (b: LosariBasemap) => void;
  rasters?: LosariRasterOverlay[];
  bathymetry?: BathymetryControlState | null;
  portSuitability?: { enabled: boolean; ukcPct: UkcScenarioKey; opacity: number } | null;
  geojson?: GeoJSON.FeatureCollection | null;
  geojsonKey?: string;
  geojsonStyle?: (feature?: GeoJSON.Feature) => L.PathOptions;
  geojsonHoverTooltip?: (feature: GeoJSON.Feature) => string;
  geojsonClickHandler?: (feature: GeoJSON.Feature) => void;
  extraGeojsons?: LosariGeoJsonLayer[];
  markers?: LosariPointMarker[];
  focus?: { lat: number; lon: number; zoom?: number; seq: number } | null;
  fitBounds?: [[number, number], [number, number]];
  fitMaxZoom?: number;
  surveyOutline?: {
    bounds: [[number, number], [number, number]];
    label: string;
  } | null;
  onMapClick?: (lat: number, lon: number) => void;
  pickedPoint?: { lat: number; lon: number } | null;
  showBasemapToggle?: boolean;
  topRightSlot?: ReactNode;
  bottomRightSlot?: ReactNode;
}

/* ---------------- Ikon marker kustom (SVG) ---------------- */

const MARKER_GLYPHS = {
  museum:
    "M3 21h18M4 18h16M6 18v-7M10 18v-7M14 18v-7M18 18v-7M12 3L3 8v2h18V8l-9-5z",
  art: "M12 2l2.4 7.2H22l-6 4.4 2.3 7.2L12 16.5l-6.3 4.3 2.3-7.2-6-4.4h7.6L12 2z",
  pin: "M12 2a7 7 0 0 1 7 7c0 5-7 13-7 13S5 14 5 9a7 7 0 0 1 7-7zm0 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  shield: "M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3z",
};

const ICON_CACHE = new Map<string, L.DivIcon>();

function createMarkerIcon(
  color: string,
  glyph: "museum" | "art" | "pin" | "shield" = "pin",
): L.DivIcon {
  const key = `${color}:${glyph}`;
  const cached = ICON_CACHE.get(key);
  if (cached) return cached;

  const size = 28;
  const path = MARKER_GLYPHS[glyph] ?? MARKER_GLYPHS.pin;
  const icon = L.divIcon({
    className: "bluetech-losari-marker",
    html: `<div style="width:${size}px;height:${size}px;border-radius:50%;background:${color};border:2.5px solid #ffffff;box-shadow:0 3px 8px rgba(4,29,48,0.38);display:flex;align-items:center;justify-content:center;">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>
    </div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -14],
    tooltipAnchor: [0, -14],
  });
  ICON_CACHE.set(key, icon);
  return icon;
}

function fmtCoord(lat: number, lon: number): string {
  const ns = lat < 0 ? "LS" : "LU";
  const ew = lon < 0 ? "BB" : "BT";
  return `${Math.abs(lat).toFixed(5)}° ${ns}, ${Math.abs(lon).toFixed(5)}° ${ew}`;
}

function makeOnEachFeature(
  hoverTooltip?: (f: GeoJSON.Feature) => string,
  clickHandler?: (f: GeoJSON.Feature) => void,
  styleFn?: (f?: GeoJSON.Feature) => L.PathOptions,
) {
  if (!hoverTooltip && !clickHandler) return undefined;
  return (feature: GeoJSON.Feature, layer: L.Layer) => {
    if (hoverTooltip) {
      layer.bindTooltip(hoverTooltip(feature), {
        sticky: true,
        direction: "top",
        offset: [0, -10],
        opacity: 0.98,
        className: "losari-hover-tooltip",
      });
    }
    if (layer instanceof L.Path) {
      const baseStyle = styleFn ? styleFn(feature) : {};
      layer.on({
        mouseover(e) {
          const target = e.target as L.Path;
          target.setStyle({
            weight: (baseStyle.weight ?? 1.5) + 1.5,
            fillOpacity: Math.min(0.82, (baseStyle.fillOpacity ?? 0.45) + 0.18),
          });
          target.bringToFront();
        },
        mouseout(e) {
          const target = e.target as L.Path;
          target.setStyle(baseStyle);
        },
        click() {
          clickHandler?.(feature);
        },
      });
    }
  };
}

/* ---------------- Bridge event & fokus peta ---------------- */

function MapController({
  focus,
  fitBounds,
  fitMaxZoom = 15,
  onReady,
  onCursorMove,
  onMapClick,
}: {
  focus?: LosariMapProps["focus"];
  fitBounds: [[number, number], [number, number]];
  fitMaxZoom?: number;
  onReady: (map: L.Map) => void;
  onCursorMove: (pos: [number, number] | null) => void;
  onMapClick?: (lat: number, lon: number) => void;
}) {
  const map = useMap();

  useEffect(() => {
    onReady(map);
  }, [map, onReady]);

  useEffect(() => {
    if (focus) {
      map.flyTo([focus.lat, focus.lon], focus.zoom ?? 16, { duration: 0.7 });
    }
  }, [focus, map]);

  useEffect(() => {
    map.fitBounds(fitBounds, { padding: [24, 24], maxZoom: fitMaxZoom });
  }, [map, fitBounds, fitMaxZoom]);

  useMapEvents({
    mousemove(e) {
      onCursorMove([e.latlng.lat, e.latlng.lng]);
    },
    mouseout() {
      onCursorMove(null);
    },
    click(e) {
      onMapClick?.(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
    },
  });

  return null;
}

/** Marker destinasi/titik dengan kartu HOVER berfoto (delay ~150 ms, fokus keyboard, Esc tutup) & popup KLIK pin. */
function InteractivePointMarker({ marker: m }: { marker: LosariPointMarker }) {
  const markerRef = useRef<L.Marker | null>(null);
  const openTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasRichCard = Boolean(m.photo || m.thumbnail || m.glyph === "museum" || m.glyph === "art");

  const clearTimers = useCallback(() => {
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    const marker = markerRef.current;
    if (!marker) return;
    const el = marker.getElement();
    if (!el) return;

    const onFocus = () => {
      clearTimers();
      if (!marker.isPopupOpen()) {
        openTimerRef.current = setTimeout(() => marker.openTooltip(), 150);
      }
    };
    const onBlur = () => {
      clearTimers();
      closeTimerRef.current = setTimeout(() => marker.closeTooltip(), 120);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        clearTimers();
        marker.closeTooltip();
        marker.closePopup();
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        clearTimers();
        marker.closeTooltip();
        marker.openPopup();
      }
    };

    el.setAttribute("tabindex", "0");
    el.setAttribute("role", "button");
    el.setAttribute("aria-label", `${m.title} (${m.category}) — tekan Enter untuk detail`);
    el.addEventListener("focus", onFocus);
    el.addEventListener("blur", onBlur);
    el.addEventListener("keydown", onKeyDown);

    return () => {
      clearTimers();
      el.removeEventListener("focus", onFocus);
      el.removeEventListener("blur", onBlur);
      el.removeEventListener("keydown", onKeyDown);
    };
  }, [m.title, m.category, clearTimers]);

  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      clearTimers();
      markerRef.current?.closeTooltip();
      markerRef.current?.closePopup();
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [clearTimers]);

  return (
    <Marker
      ref={markerRef}
      position={[m.lat, m.lon]}
      icon={createMarkerIcon(m.color, m.glyph)}
      zIndexOffset={520}
      keyboard
      title={m.title}
      eventHandlers={{
        mouseover: (e) => {
          clearTimers();
          const mk = e.target as L.Marker;
          mk.closeTooltip();
          if (!mk.isPopupOpen()) {
            openTimerRef.current = setTimeout(() => {
              if (!mk.isPopupOpen()) mk.openTooltip();
            }, 150);
          }
        },
        mouseout: (e) => {
          clearTimers();
          const mk = e.target as L.Marker;
          closeTimerRef.current = setTimeout(() => mk.closeTooltip(), 120);
        },
        click: (e) => {
          clearTimers();
          (e.target as L.Marker).closeTooltip();
        },
      }}
    >
      <Tooltip direction="top" offset={[0, -20]} opacity={0.99} className="losari-hover-tooltip">
        {hasRichCard ? (
          <DestinationCardContent
            mode="hover"
            title={m.title}
            category={m.category}
            description={m.description}
            color={m.color}
            photo={m.photo}
            thumbnail={m.thumbnail}
            alt={m.photoAlt}
            dataStatus={m.dataStatus}
          />
        ) : (
          <div className="min-w-[170px] max-w-[230px]">
            <p className="text-[11px] font-semibold tracking-wide text-ocean-500 uppercase">
              {m.category}
            </p>
            <p className="text-[12.5px] font-bold text-ocean-900">{m.title}</p>
            <p className="mt-0.5 text-[11px] leading-snug text-ocean-700">{m.description}</p>
          </div>
        )}
      </Tooltip>
      <Popup maxWidth={290}>
        {hasRichCard ? (
          <DestinationCardContent
            mode="pinned"
            title={m.title}
            category={m.category}
            description={m.description}
            longDescription={m.longDescription}
            color={m.color}
            photo={m.photo}
            thumbnail={m.thumbnail}
            alt={m.photoAlt}
            extra={m.extra}
            credit={m.credit}
            coordText={fmtCoord(m.lat, m.lon)}
            dataStatus={m.dataStatus}
          />
        ) : (
          <div className="w-[245px] text-[12px] leading-snug text-ocean-900">
            <span
              className="inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
              style={{ backgroundColor: m.color }}
            >
              {m.category}
            </span>
            <p className="mt-1.5 text-[13.5px] font-bold">{m.title}</p>
            <p className="mt-1 text-ocean-700">{m.description}</p>
            {m.extra ? <p className="mt-1 text-[11px] text-ocean-500">{m.extra}</p> : null}
            <p className="mt-2 rounded bg-ocean-50 px-2 py-1 font-mono text-[10.5px] text-ocean-700">
              {fmtCoord(m.lat, m.lon)}
            </p>
          </div>
        )}
      </Popup>
    </Marker>
  );
}

/* ---------------- Komponen Utama ---------------- */

export function LosariMap({
  height = "500px",
  basemap: controlledBasemap,
  onBasemapChange,
  rasters = [],
  bathymetry = null,
  portSuitability = null,
  geojson = null,
  geojsonKey = "gj",
  geojsonStyle,
  geojsonHoverTooltip,
  geojsonClickHandler,
  extraGeojsons = [],
  markers = [],
  focus = null,
  fitBounds = LOSARI_BOUNDS,
  fitMaxZoom = 15,
  surveyOutline = null,
  onMapClick,
  pickedPoint = null,
  showBasemapToggle = true,
  topRightSlot,
  bottomRightSlot,
}: LosariMapProps) {
  const [internalBasemap, setInternalBasemap] = useState<LosariBasemap>("standard");
  const basemap = controlledBasemap ?? internalBasemap;
  const mapRef = useRef<L.Map | null>(null);
  const coordRef = useRef<HTMLDivElement | null>(null);

  const handleCursorMove = useCallback((pos: [number, number] | null) => {
    if (!coordRef.current) return;
    coordRef.current.textContent = pos
      ? fmtCoord(pos[0], pos[1])
      : "Kawasan Pantai Losari · WGS 84";
  }, []);

  const cycleBasemap = () => {
    const order: LosariBasemap[] = ["satelit", "standard", "nautical"];
    const next = order[(order.indexOf(basemap) + 1) % order.length];
    if (onBasemapChange) onBasemapChange(next);
    else setInternalBasemap(next);
  };

  const handleReady = useCallback((m: L.Map) => {
    mapRef.current = m;
  }, []);

  const basemapUrl =
    basemap === "satelit"
      ? "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
      : "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";

  const basemapAttrib =
    basemap === "satelit"
      ? "Sources: Esri, Maxar, Earthstar Geographics, and the GIS User Community"
      : '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>';

  const onEachFeature = useMemo(
    () => makeOnEachFeature(geojsonHoverTooltip, geojsonClickHandler, geojsonStyle),
    [geojsonHoverTooltip, geojsonClickHandler, geojsonStyle],
  );

  const isNautical = basemap === "nautical";

  return (
    <div
      className="relative w-full overflow-hidden rounded-2xl border border-border bg-secondary/40"
      style={{ height }}
    >
      <MapContainer
        center={LOSARI_CENTER}
        zoom={LOSARI_DEFAULT_ZOOM}
        minZoom={12}
        maxZoom={20}
        zoomControl={false}
        attributionControl={!isNautical}
        className={isNautical ? "chart-sea h-full w-full" : "h-full w-full"}
      >
        {isNautical ? (
          <NauticalChartBackdropLayers />
        ) : (
          <TileLayer
            key={basemap}
            url={basemapUrl}
            attribution={basemapAttrib}
            maxNativeZoom={18}
            maxZoom={20}
          />
        )}

        <MapController
          focus={focus}
          fitBounds={fitBounds}
          fitMaxZoom={fitMaxZoom}
          onReady={handleReady}
          onCursorMove={handleCursorMove}
          onMapClick={onMapClick}
        />

        {/* Garis batas tegas area survei batimetri + label di sudut kiri atas agar tidak menutupi angka kedalaman */}
        {surveyOutline ? (
          <>
            <Rectangle
              bounds={surveyOutline.bounds}
              pathOptions={{
                color: "#0b3d5f",
                weight: 2.4,
                dashArray: "7 5",
                opacity: 0.95,
                fill: false,
                interactive: false,
              }}
            />
            <Marker
              position={[surveyOutline.bounds[1][0], surveyOutline.bounds[0][1]]}
              interactive={false}
              keyboard={false}
              zIndexOffset={450}
              icon={L.divIcon({
                className: "survey-outline-label",
                html: `<div style="display:inline-block;transform:translate(6px,-10px);white-space:nowrap;border-radius:6px;border:1px solid rgba(11,61,95,0.45);background:rgba(255,255,255,0.94);padding:2px 7px;font-size:10.5px;font-weight:700;color:#0b3d5f;box-shadow:0 2px 6px rgba(0,0,0,0.12);">${surveyOutline.label}</div>`,
                iconSize: [0, 0],
                iconAnchor: [0, 0],
              })}
            />
          </>
        ) : null}

        {/* Titik terpilih (mode input koordinat Admin) */}
        {pickedPoint ? (
          <Marker
            position={[pickedPoint.lat, pickedPoint.lon]}
            icon={createMarkerIcon("#e11d48", "pin")}
            zIndexOffset={700}
          >
            <Tooltip permanent direction="top" offset={[0, -14]} className="losari-hover-tooltip">
              <span className="font-mono text-[11px] font-semibold text-ocean-900">
                Titik dipilih: {pickedPoint.lat.toFixed(5)}, {pickedPoint.lon.toFixed(5)}
              </span>
            </Tooltip>
          </Marker>
        ) : null}

        {/* Layer overlay raster PNG (hasil pra-proses EPSG:4326) */}
        {rasters.map((r, idx) => (
          <ImageOverlay
            key={r.id}
            url={r.url}
            bounds={r.bounds}
            opacity={r.opacity}
            zIndex={r.zIndex ?? 200 + idx}
            className="losari-raster-overlay"
          />
        ))}

        {/* Layer overlay Kesesuaian Pelabuhan (UKC 10/15/20%, di tumpukan fill bawah) */}
        {portSuitability ? (
          <PortSuitabilityOverlayLayer
            enabled={portSuitability.enabled}
            ukcPct={portSuitability.ukcPct}
            opacity={portSuitability.opacity}
          />
        ) : null}

        {/* Layer Batimetri bersama (Shading DEM + Kontur 0,5 m + Single-Canvas Soundings USV) */}
        {bathymetry ? <BathymetryMapLayers state={bathymetry} /> : null}

        {/* Layer poligon GeoJSON utama dengan tooltip hover */}
        {geojson ? (
          <LeafletGeoJSON
            key={geojsonKey}
            data={geojson}
            style={geojsonStyle}
            onEachFeature={onEachFeature}
          />
        ) : null}

        {/* Layer poligon GeoJSON tambahan (untuk Peta Interaktif gabungan semua zona) */}
        {extraGeojsons.map((layer) => (
          <LeafletGeoJSON
            key={layer.id}
            data={layer.data}
            style={layer.style}
            onEachFeature={makeOnEachFeature(layer.hoverTooltip, layer.onClick, layer.style)}
          />
        ))}

        {/* Marker titik atraksi / mitigasi dengan kartu hover berfoto (delay 150ms) & popup klik pin */}
        {markers.map((m) => (
          <InteractivePointMarker key={m.id} marker={m} />
        ))}
      </MapContainer>

      {/* Chrome Peta Laut (judul lokal, kompas, skala grafis, catatan bawah) saat Mode Peta Laut aktif */}
      {isNautical ? <NauticalChartChromeOverlays titleOffsetLeft /> : null}

      {/* Kontrol peta kiri atas */}
      <div className="absolute top-3 left-3 z-[700] flex flex-col gap-1.5">
        <div className="flex flex-col overflow-hidden rounded-xl border border-border/80 bg-white/95 shadow-sm backdrop-blur-sm dark:bg-ocean-900/95">
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn()}
            aria-label="Perbesar peta"
            title="Perbesar peta"
            className="flex size-9 items-center justify-center text-foreground transition-colors hover:bg-secondary"
          >
            <Plus className="size-4" />
          </button>
          <div className="mx-1.5 border-t border-border/70" />
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut()}
            aria-label="Perkecil peta"
            title="Perkecil peta"
            className="flex size-9 items-center justify-center text-foreground transition-colors hover:bg-secondary"
          >
            <Minus className="size-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => mapRef.current?.fitBounds(fitBounds, { padding: [20, 20], maxZoom: 15 })}
          aria-label="Pusatkan ke Kawasan Pantai Losari"
          title="Pusatkan ke Kawasan Pantai Losari"
          className="flex size-9 items-center justify-center rounded-xl border border-border/80 bg-white/95 text-foreground shadow-sm backdrop-blur-sm transition-colors hover:bg-secondary dark:bg-ocean-900/95"
        >
          <Crosshair className="size-4" />
        </button>

        {showBasemapToggle ? (
          <button
            type="button"
            onClick={cycleBasemap}
            aria-label="Ganti mode peta dasar"
            title="Klik untuk berganti antara Satelit Esri, Peta Jalan OSM, dan Peta Laut"
            className={`flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-[11.5px] font-semibold shadow-sm backdrop-blur-sm transition-colors ${
              isNautical
                ? "border-[#8a7c4e] bg-[#f7f6ee] text-[#173c58]"
                : basemap === "satelit"
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border/80 bg-white/95 text-foreground hover:bg-secondary dark:bg-ocean-900/95"
            }`}
          >
            {isNautical ? (
              <Compass className="size-3.5 shrink-0" />
            ) : (
              <Globe className="size-3.5 shrink-0" />
            )}
            <span className="hidden sm:inline">
              {isNautical ? "Peta Laut" : basemap === "satelit" ? "Satelit" : "OSM"}
            </span>
          </button>
        ) : null}
      </div>

      {/* Slot kanan atas */}
      {topRightSlot ? <div className="absolute top-3 right-3 z-[700]">{topRightSlot}</div> : null}

      {/* Koordinat kursor kiri bawah */}
      <div
        ref={coordRef}
        className="pointer-events-none absolute bottom-3 left-3 z-[700] hidden rounded-lg border border-border/70 bg-white/90 px-2.5 py-1 font-mono text-[10.5px] text-foreground/85 shadow-sm backdrop-blur-sm sm:block dark:bg-ocean-900/90"
      >
        Kawasan Pantai Losari · WGS 84
      </div>

      {/* Slot kanan bawah (legenda terpadu) */}
      {bottomRightSlot ? (
        <div className="absolute right-3 bottom-7 z-[700] max-w-[270px]">{bottomRightSlot}</div>
      ) : null}
    </div>
  );
}
