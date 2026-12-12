"use client";

/**
 * Panel Kontrol Layer Terpadu (Spesifikasi 4.3) — SATU komponen dipakai bersama oleh keempat menu peta:
 *   1. Peta Interaktif (`peta`)
 *   2. Kesesuaian Pelabuhan (`pelabuhan`)
 *   3. Zona Potensial Wisata (`wisata`)
 *   4. Mitigasi Bencana (`mitigasi`)
 *
 * Fitur:
 *  - Tombol tema cepat (Kedalaman, Kesesuaian, Wisata, Bahaya)
 *  - Grup lipat (default hanya "Kedalaman" terbuka): Kedalaman, Kesesuaian Pelabuhan (UKC 10/15/20%),
 *    Bahaya (1 checkbox + 1 dropdown tanpa raster duplikat), Wisata, Mitigasi, Lanjutan (terlipat)
 *  - Slider opasitas untuk setiap layer isi (raster / poligon)
 *  - Peringatan otomatis jika > 2 layer isi aktif bersamaan
 *  - Badge status data ("Data asli" / "Olahan" / "Simulasi") pada tiap layer
 *  - Tombol "Atur ulang tampilan", simpan pilihan per menu selama sesi, terlipat di layar kecil
 */

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Anchor,
  ChevronDown,
  Compass,
  Crosshair,
  Info,
  Layers,
  Loader2,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Waves,
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import {
  UKC_SCENARIO_LIST,
  type UkcScenarioKey,
} from "@/lib/kesesuaian-pelabuhan";

export type MapMenuId = "peta" | "pelabuhan" | "wisata" | "mitigasi";

/**
 * Hanya 3 jenis bahaya yang berbeda datanya yang ditawarkan di dropdown publik.
 * bahaya_cuaca_ekstrem.tif & bahaya_gempa_bumi.tif disembunyikan sementara (identik MD5 -> data/ANOMALI.md).
 */
export type PublicHazardRasterId =
  | "bahaya_terpadu"
  | "bahaya_banjir"
  | "bahaya_gelombang_abrasi";

export const PUBLIC_HAZARD_OPTIONS: {
  id: PublicHazardRasterId;
  label: string;
  shortDesc: string;
}[] = [
  {
    id: "bahaya_terpadu",
    label: "Bahaya Terpadu (Kelas 1–3)",
    shortDesc: "Zonasi bahaya gabungan kelas Rendah–Tinggi (30 m)",
  },
  {
    id: "bahaya_banjir",
    label: "Indeks Bahaya Banjir (0–1)",
    shortDesc: "Indeks bahaya banjir pesisir & daratan (30 m)",
  },
  {
    id: "bahaya_gelombang_abrasi",
    label: "Gelombang Ekstrem & Abrasi (0–1)",
    shortDesc: "Indeks bahaya gelombang ekstrem & abrasi pesisir (30 m)",
  },
];

export interface UnifiedMapLayerState {
  // Grup 1: Kedalaman
  showDepthShading: boolean;
  depthShadingOpacity: number;
  showContours: boolean;
  showSoundings: boolean;
  // Grup 2: Kesesuaian Pelabuhan
  showPortSuitability: boolean;
  portSuitabilityOpacity: number;
  ukcPct: UkcScenarioKey;
  // Grup 3: Bahaya (1 checkbox + 1 dropdown)
  showHazard: boolean;
  hazardId: PublicHazardRasterId;
  hazardOpacity: number;
  // Grup 4: Wisata
  showZonaWisata: boolean;
  zonaWisataOpacity: number;
  showTitikWisata: boolean;
  // Grup 5: Mitigasi
  showZonaMitigasi: boolean;
  zonaMitigasiOpacity: number;
  showTitikMitigasi: boolean;
  // Grup 6: Lanjutan (terlipat)
  showPotensiWisataRaster: boolean;
  potensiWisataRasterOpacity: number;
}

const SESSION_PREFIX = "bluetech-layer-state-v1:";
const UKC_SHARED_KEY = "bluetech-ukc-shared-v1";

export function getMenuDefaultLayerState(menuId: MapMenuId): UnifiedMapLayerState {
  const base: UnifiedMapLayerState = {
    showDepthShading: false,
    depthShadingOpacity: 0.82,
    showContours: true,
    showSoundings: true,
    showPortSuitability: false,
    portSuitabilityOpacity: 0.82,
    ukcPct: 15,
    showHazard: false,
    hazardId: "bahaya_terpadu",
    hazardOpacity: 0.7,
    showZonaWisata: false,
    zonaWisataOpacity: 0.45,
    showTitikWisata: false,
    showZonaMitigasi: false,
    zonaMitigasiOpacity: 0.48,
    showTitikMitigasi: false,
    showPotensiWisataRaster: false,
    potensiWisataRasterOpacity: 0.7,
  };

  if (menuId === "peta") {
    return {
      ...base,
      showDepthShading: true,
      showContours: true,
      showSoundings: true,
      showTitikWisata: true,
    };
  }
  if (menuId === "pelabuhan") {
    return {
      ...base,
      showPortSuitability: true,
      ukcPct: 15,
      showContours: true,
      showSoundings: true,
    };
  }
  if (menuId === "wisata") {
    return {
      ...base,
      showZonaWisata: true,
      showTitikWisata: true,
      showContours: true,
      showSoundings: true,
    };
  }
  // mitigasi
  return {
    ...base,
    showZonaMitigasi: true,
    showContours: true,
    showSoundings: true,
  };
}

export function loadStoredLayerState(menuId: MapMenuId): UnifiedMapLayerState {
  const def = getMenuDefaultLayerState(menuId);
  if (typeof window === "undefined") return def;
  try {
    const raw = sessionStorage.getItem(SESSION_PREFIX + menuId);
    const sharedUkcRaw = sessionStorage.getItem(UKC_SHARED_KEY);
    const sharedUkc =
      sharedUkcRaw === "10" || sharedUkcRaw === "15" || sharedUkcRaw === "20"
        ? (Number(sharedUkcRaw) as UkcScenarioKey)
        : null;
    if (!raw) return sharedUkc ? { ...def, ukcPct: sharedUkc } : def;
    const parsed = JSON.parse(raw) as Partial<UnifiedMapLayerState>;
    return {
      ...def,
      ...parsed,
      ukcPct: sharedUkc ?? parsed.ukcPct ?? def.ukcPct,
    };
  } catch {
    return def;
  }
}

export function saveStoredLayerState(menuId: MapMenuId, state: UnifiedMapLayerState) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(SESSION_PREFIX + menuId, JSON.stringify(state));
    sessionStorage.setItem(UKC_SHARED_KEY, String(state.ukcPct));
  } catch {}
}

/** Hitung jumlah layer isi (raster / poligon fill) yang sedang aktif. */
export function countActiveFilledLayers(state: UnifiedMapLayerState): number {
  let n = 0;
  if (state.showDepthShading) n++;
  if (state.showPortSuitability) n++;
  if (state.showHazard) n++;
  if (state.showZonaWisata) n++;
  if (state.showZonaMitigasi) n++;
  if (state.showPotensiWisataRaster) n++;
  return n;
}

export function DataStatusPill({ status }: { status: "asli" | "olahan" | "simulasi" }) {
  const styles =
    status === "asli"
      ? "bg-reef-500/15 text-reef-700 dark:text-reef-300 border-reef-500/30"
      : status === "olahan"
        ? "bg-ocean-500/12 text-ocean-700 dark:text-ocean-200 border-ocean-500/30"
        : "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/35";
  const label = status === "asli" ? "Data asli" : status === "olahan" ? "Olahan" : "Simulasi";
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full border px-1.5 py-0.5 text-[9.5px] font-semibold leading-none",
        styles,
      )}
    >
      {label}
    </span>
  );
}

interface MapLayerPanelProps {
  menuId: MapMenuId;
  state: UnifiedMapLayerState;
  onChange: (next: UnifiedMapLayerState) => void;
  onFocusBathymetry?: () => void;
  /** Tampilkan opsi titik laporan/mitigasi (mis. pada Peta Interaktif) */
  allowMitigasiPoints?: boolean;
  /** Status lazy-load aset raster/kesesuaian */
  loadingHint?: string | null;
  errorHint?: string | null;
}

type GroupKey = "kedalaman" | "pelabuhan" | "bahaya" | "wisata" | "mitigasi" | "lanjutan";

export function MapLayerPanel({
  menuId,
  state,
  onChange,
  onFocusBathymetry,
  allowMitigasiPoints = false,
  loadingHint = null,
  errorHint = null,
}: MapLayerPanelProps) {
  // Di layar kecil (< lg), panel terlipat secara default
  const [mobileOpen, setMobileOpen] = useState(false);
  // Hanya grup "Kedalaman" yang terbuka secara default (Spesifikasi 4.3)
  const [openGroups, setOpenGroups] = useState<Record<GroupKey, boolean>>({
    kedalaman: true,
    pelabuhan: false,
    bahaya: false,
    wisata: false,
    mitigasi: false,
    lanjutan: false,
  });

  // Simpan pilihan pengguna per menu selama sesi
  useEffect(() => {
    saveStoredLayerState(menuId, state);
  }, [menuId, state]);

  const filledCount = useMemo(() => countActiveFilledLayers(state), [state]);

  const toggleGroup = (k: GroupKey) =>
    setOpenGroups((prev) => ({ ...prev, [k]: !prev[k] }));

  const patch = (p: Partial<UnifiedMapLayerState>) => onChange({ ...state, ...p });

  const applyTheme = (theme: "kedalaman" | "kesesuaian" | "wisata" | "bahaya") => {
    const offAll: Partial<UnifiedMapLayerState> = {
      showDepthShading: false,
      showPortSuitability: false,
      showHazard: false,
      showZonaWisata: false,
      showTitikWisata: false,
      showZonaMitigasi: false,
      showTitikMitigasi: false,
      showPotensiWisataRaster: false,
      showContours: true,
      showSoundings: true,
    };

    if (theme === "kedalaman") {
      onChange({ ...state, ...offAll, showDepthShading: true });
      setOpenGroups((g) => ({ ...g, kedalaman: true }));
      onFocusBathymetry?.();
    } else if (theme === "kesesuaian") {
      onChange({ ...state, ...offAll, showPortSuitability: true });
      setOpenGroups((g) => ({ ...g, pelabuhan: true }));
      onFocusBathymetry?.();
    } else if (theme === "wisata") {
      onChange({ ...state, ...offAll, showZonaWisata: true, showTitikWisata: true });
      setOpenGroups((g) => ({ ...g, wisata: true }));
    } else if (theme === "bahaya") {
      onChange({
        ...state,
        ...offAll,
        showHazard: true,
        showZonaMitigasi: true,
        showSoundings: false,
      });
      setOpenGroups((g) => ({ ...g, bahaya: true, mitigasi: true }));
    }
  };

  const resetDefaults = () => {
    onChange(getMenuDefaultLayerState(menuId));
  };

  return (
    <aside className="pub-card flex flex-col gap-3.5 rounded-2xl p-4">
      {/* Header panel + tombol buka/tutup mobile */}
      <div className="flex items-center justify-between gap-2 border-b border-border/70 pb-3">
        <div className="flex items-center gap-2">
          <Layers className="size-4.5 text-primary" />
          <div>
            <h2 className="text-[14px] font-bold text-foreground">Kontrol Layer Peta</h2>
            <p className="text-[11px] text-muted-foreground">
              {filledCount} layer isi aktif · klik grup untuk membuka
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={resetDefaults}
            title="Atur ulang tampilan layer ke bawaan menu ini"
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-1 text-[11px] font-semibold text-foreground transition-colors hover:bg-secondary"
          >
            <RotateCcw className="size-3.5" />
            <span className="hidden sm:inline">Atur ulang</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-expanded={mobileOpen}
            className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground lg:hidden"
          >
            <SlidersHorizontal className="size-3.5" />
            {mobileOpen ? "Tutup" : "Layer"}
          </button>
        </div>
      </div>

      {/* Isi panel (terlipat di mobile sampai diklik, selalu terbuka di desktop >= lg) */}
      <div className={cn("flex-col gap-3.5", mobileOpen ? "flex" : "hidden lg:flex")}>
        {/* Tombol Tema Cepat */}
        <div>
          <p className="mb-1.5 text-[10.5px] font-bold tracking-wider text-muted-foreground uppercase">
            Tema Cepat
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                { id: "kedalaman", label: "Kedalaman", icon: Waves },
                { id: "kesesuaian", label: "Kesesuaian", icon: Anchor },
                { id: "wisata", label: "Wisata", icon: Compass },
                { id: "bahaya", label: "Bahaya", icon: ShieldAlert },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => applyTheme(t.id)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-secondary/45 px-2.5 py-1.5 text-[11.5px] font-semibold text-foreground transition-colors hover:border-primary/45 hover:bg-primary/10 hover:text-primary"
                >
                  <Icon className="size-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Peringatan jika > 2 layer isi aktif bersamaan */}
        {filledCount > 2 ? (
          <div
            role="status"
            className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-2.5 text-[11px] leading-snug text-amber-900 dark:text-amber-200"
          >
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-300" />
            <span>
              <b>{filledCount} layer isi aktif sekaligus.</b> Turunkan opasitas atau matikan salah
              satu layer agar warna peta tidak saling menutup.
            </span>
          </div>
        ) : null}

        {loadingHint ? (
          <div className="flex items-center gap-2 rounded-xl border border-info/30 bg-info/10 px-3 py-2 text-[11.5px] text-info">
            <Loader2 className="size-3.5 animate-spin" />
            <span>{loadingHint}</span>
          </div>
        ) : null}

        {errorHint ? (
          <div className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-[11.5px] text-destructive">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
            <span>{errorHint}</span>
          </div>
        ) : null}

        {/* Daftar 6 Grup Lipat */}
        <div className="flex max-h-[540px] flex-col gap-2.5 overflow-y-auto pr-0.5">
          {/* GRUP 1: KEDALAMAN (Terbuka secara default) */}
          <div className="rounded-xl border border-ocean-500/30 bg-ocean-500/[0.04]">
            <button
              type="button"
              onClick={() => toggleGroup("kedalaman")}
              aria-expanded={openGroups.kedalaman}
              className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
            >
              <span className="flex items-center gap-1.5 text-[12px] font-bold text-ocean-800 dark:text-ocean-100">
                <Waves className="size-3.5 text-primary" />
                Kedalaman (LLWS)
              </span>
              <ChevronDown
                className={cn(
                  "size-4 text-muted-foreground transition-transform",
                  openGroups.kedalaman && "rotate-180",
                )}
              />
            </button>
            {openGroups.kedalaman ? (
              <div className="flex flex-col gap-2.5 border-t border-border/60 px-3 py-2.5 text-[12px]">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex cursor-pointer items-center gap-2 font-medium text-foreground">
                      <Checkbox
                        checked={state.showDepthShading}
                        onCheckedChange={(v) => patch({ showDepthShading: !!v })}
                      />
                      Shading Kedalaman (DEM)
                    </label>
                    <DataStatusPill status="olahan" />
                  </div>
                  {state.showDepthShading ? (
                    <div className="pl-6">
                      <div className="flex justify-between text-[10.5px] text-muted-foreground">
                        <span>Opasitas shading</span>
                        <span className="font-mono font-semibold text-foreground">
                          {Math.round(state.depthShadingOpacity * 100)}%
                        </span>
                      </div>
                      <Slider
                        value={[Math.round(state.depthShadingOpacity * 100)]}
                        min={20}
                        max={100}
                        step={5}
                        onValueChange={(v) => patch({ depthShadingOpacity: (v[0] ?? 82) / 100 })}
                        className="mt-1"
                      />
                    </div>
                  ) : null}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <label className="flex cursor-pointer items-center gap-2 font-medium text-foreground">
                    <Checkbox
                      checked={state.showContours}
                      onCheckedChange={(v) => patch({ showContours: !!v })}
                    />
                    Kontur Isobath 0,5 m
                  </label>
                  <DataStatusPill status="olahan" />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <label className="flex cursor-pointer items-center gap-2 font-medium text-foreground">
                    <Checkbox
                      checked={state.showSoundings}
                      onCheckedChange={(v) => patch({ showSoundings: !!v })}
                    />
                    Sounding USV (8.909 titik)
                  </label>
                  <DataStatusPill status="asli" />
                </div>

                {onFocusBathymetry ? (
                  <button
                    type="button"
                    onClick={onFocusBathymetry}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-primary/35 bg-primary/10 py-1 text-[11px] font-semibold text-primary transition-colors hover:bg-primary/18"
                  >
                    <Crosshair className="size-3.5" />
                    Pusatkan ke Area Survei (13,15 Ha)
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* GRUP 2: KESESUAIAN PELABUHAN */}
          <div className="rounded-xl border border-border/80 bg-card/70">
            <button
              type="button"
              onClick={() => toggleGroup("pelabuhan")}
              aria-expanded={openGroups.pelabuhan}
              className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
            >
              <span className="flex items-center gap-1.5 text-[12px] font-bold text-foreground">
                <Anchor className="size-3.5 text-primary" />
                Kesesuaian Pelabuhan
              </span>
              <ChevronDown
                className={cn(
                  "size-4 text-muted-foreground transition-transform",
                  openGroups.pelabuhan && "rotate-180",
                )}
              />
            </button>
            {openGroups.pelabuhan ? (
              <div className="flex flex-col gap-2.5 border-t border-border/60 px-3 py-2.5 text-[12px]">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex cursor-pointer items-center gap-2 font-medium text-foreground">
                    <Checkbox
                      checked={state.showPortSuitability}
                      onCheckedChange={(v) => patch({ showPortSuitability: !!v })}
                    />
                    Zona Kesesuaian (Draft + UKC)
                  </label>
                  <DataStatusPill status="olahan" />
                </div>

                <div>
                  <p className="mb-1 text-[10.5px] font-semibold text-muted-foreground">
                    Skenario Gross UKC (% dari draft):
                  </p>
                  <div className="grid grid-cols-3 gap-1">
                    {UKC_SCENARIO_LIST.map((sc) => (
                      <button
                        key={sc.pct}
                        type="button"
                        onClick={() => patch({ ukcPct: sc.pct, showPortSuitability: true })}
                        className={cn(
                          "rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors",
                          state.ukcPct === sc.pct
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-secondary/50 text-foreground hover:bg-secondary",
                        )}
                      >
                        {sc.pct}%
                      </button>
                    ))}
                  </div>
                </div>

                {state.showPortSuitability ? (
                  <div>
                    <div className="flex justify-between text-[10.5px] text-muted-foreground">
                      <span>Opasitas kesesuaian</span>
                      <span className="font-mono font-semibold text-foreground">
                        {Math.round(state.portSuitabilityOpacity * 100)}%
                      </span>
                    </div>
                    <Slider
                      value={[Math.round(state.portSuitabilityOpacity * 100)]}
                      min={20}
                      max={100}
                      step={5}
                      onValueChange={(v) => patch({ portSuitabilityOpacity: (v[0] ?? 82) / 100 })}
                      className="mt-1"
                    />
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* GRUP 3: BAHAYA (1 checkbox + 1 dropdown, tanpa duplikat) */}
          <div className="rounded-xl border border-border/80 bg-card/70">
            <button
              type="button"
              onClick={() => toggleGroup("bahaya")}
              aria-expanded={openGroups.bahaya}
              className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
            >
              <span className="flex items-center gap-1.5 text-[12px] font-bold text-foreground">
                <ShieldAlert className="size-3.5 text-destructive" />
                Bahaya
              </span>
              <ChevronDown
                className={cn(
                  "size-4 text-muted-foreground transition-transform",
                  openGroups.bahaya && "rotate-180",
                )}
              />
            </button>
            {openGroups.bahaya ? (
              <div className="flex flex-col gap-2.5 border-t border-border/60 px-3 py-2.5 text-[12px]">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex cursor-pointer items-center gap-2 font-medium text-foreground">
                    <Checkbox
                      checked={state.showHazard}
                      onCheckedChange={(v) => patch({ showHazard: !!v })}
                    />
                    Tampilkan bahaya
                  </label>
                  <DataStatusPill status="olahan" />
                </div>

                <div className="flex flex-col gap-1">
                  <label
                    htmlFor={`hazard-select-${menuId}`}
                    className="text-[10.5px] font-semibold text-muted-foreground"
                  >
                    Jenis bahaya (1 layer sekaligus):
                  </label>
                  <select
                    id={`hazard-select-${menuId}`}
                    value={state.hazardId}
                    onChange={(e) =>
                      patch({
                        hazardId: e.target.value as PublicHazardRasterId,
                        showHazard: true,
                      })
                    }
                    className="pub-input h-9 rounded-lg px-2.5 text-[11.5px] font-medium outline-none"
                  >
                    {PUBLIC_HAZARD_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {state.showHazard ? (
                  <div>
                    <div className="flex justify-between text-[10.5px] text-muted-foreground">
                      <span>Opasitas bahaya</span>
                      <span className="font-mono font-semibold text-foreground">
                        {Math.round(state.hazardOpacity * 100)}%
                      </span>
                    </div>
                    <Slider
                      value={[Math.round(state.hazardOpacity * 100)]}
                      min={15}
                      max={100}
                      step={5}
                      onValueChange={(v) => patch({ hazardOpacity: (v[0] ?? 70) / 100 })}
                      className="mt-1"
                    />
                  </div>
                ) : null}

                <p className="flex items-start gap-1.5 rounded-lg bg-amber-500/10 p-2 text-[10.5px] leading-snug text-amber-900 dark:text-amber-200">
                  <Info className="mt-0.5 size-3.5 shrink-0" />
                  <span>
                    <b>Catatan kualitas data:</b> Raster <i>Cuaca Ekstrem</i> &amp;{" "}
                    <i>Gempa Bumi</i> disembunyikan sementara karena kedua file sumber identik
                    (perlu verifikasi — lihat Sumber Data &amp; Metode).
                  </span>
                </p>
              </div>
            ) : null}
          </div>

          {/* GRUP 4: WISATA */}
          <div className="rounded-xl border border-border/80 bg-card/70">
            <button
              type="button"
              onClick={() => toggleGroup("wisata")}
              aria-expanded={openGroups.wisata}
              className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
            >
              <span className="flex items-center gap-1.5 text-[12px] font-bold text-foreground">
                <Compass className="size-3.5 text-reef-600" />
                Wisata
              </span>
              <ChevronDown
                className={cn(
                  "size-4 text-muted-foreground transition-transform",
                  openGroups.wisata && "rotate-180",
                )}
              />
            </button>
            {openGroups.wisata ? (
              <div className="flex flex-col gap-2.5 border-t border-border/60 px-3 py-2.5 text-[12px]">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex cursor-pointer items-center gap-2 font-medium text-foreground">
                    <Checkbox
                      checked={state.showTitikWisata}
                      onCheckedChange={(v) => patch({ showTitikWisata: !!v })}
                    />
                    Titik Atraksi Wisata (8 destinasi)
                  </label>
                  <DataStatusPill status="asli" />
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex cursor-pointer items-center gap-2 font-medium text-foreground">
                      <Checkbox
                        checked={state.showZonaWisata}
                        onCheckedChange={(v) => patch({ showZonaWisata: !!v })}
                      />
                      Zona Potensial Wisata
                    </label>
                    <DataStatusPill status="olahan" />
                  </div>
                  {state.showZonaWisata ? (
                    <div className="pl-6">
                      <div className="flex justify-between text-[10.5px] text-muted-foreground">
                        <span>Opasitas zona wisata</span>
                        <span className="font-mono font-semibold text-foreground">
                          {Math.round(state.zonaWisataOpacity * 100)}%
                        </span>
                      </div>
                      <Slider
                        value={[Math.round(state.zonaWisataOpacity * 100)]}
                        min={15}
                        max={90}
                        step={5}
                        onValueChange={(v) => patch({ zonaWisataOpacity: (v[0] ?? 45) / 100 })}
                        className="mt-1"
                      />
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>

          {/* GRUP 5: MITIGASI */}
          <div className="rounded-xl border border-border/80 bg-card/70">
            <button
              type="button"
              onClick={() => toggleGroup("mitigasi")}
              aria-expanded={openGroups.mitigasi}
              className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
            >
              <span className="flex items-center gap-1.5 text-[12px] font-bold text-foreground">
                <ShieldAlert className="size-3.5 text-ocean-600" />
                Mitigasi
              </span>
              <ChevronDown
                className={cn(
                  "size-4 text-muted-foreground transition-transform",
                  openGroups.mitigasi && "rotate-180",
                )}
              />
            </button>
            {openGroups.mitigasi ? (
              <div className="flex flex-col gap-2.5 border-t border-border/60 px-3 py-2.5 text-[12px]">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex cursor-pointer items-center gap-2 font-medium text-foreground">
                      <Checkbox
                        checked={state.showZonaMitigasi}
                        onCheckedChange={(v) => patch({ showZonaMitigasi: !!v })}
                      />
                      Zona Mitigasi &amp; Sempadan
                    </label>
                    <DataStatusPill status="olahan" />
                  </div>
                  {state.showZonaMitigasi ? (
                    <div className="pl-6">
                      <div className="flex justify-between text-[10.5px] text-muted-foreground">
                        <span>Opasitas zona mitigasi</span>
                        <span className="font-mono font-semibold text-foreground">
                          {Math.round(state.zonaMitigasiOpacity * 100)}%
                        </span>
                      </div>
                      <Slider
                        value={[Math.round(state.zonaMitigasiOpacity * 100)]}
                        min={15}
                        max={90}
                        step={5}
                        onValueChange={(v) => patch({ zonaMitigasiOpacity: (v[0] ?? 48) / 100 })}
                        className="mt-1"
                      />
                    </div>
                  ) : null}
                </div>

                {allowMitigasiPoints ? (
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex cursor-pointer items-center gap-2 font-medium text-foreground">
                      <Checkbox
                        checked={state.showTitikMitigasi}
                        onCheckedChange={(v) => patch({ showTitikMitigasi: !!v })}
                      />
                      Titik Laporan Masyarakat
                    </label>
                    <DataStatusPill status="asli" />
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* GRUP 6: LANJUTAN (Terlipat secara default) */}
          <div className="rounded-xl border border-dashed border-border/80 bg-secondary/25">
            <button
              type="button"
              onClick={() => toggleGroup("lanjutan")}
              aria-expanded={openGroups.lanjutan}
              className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
            >
              <span className="flex items-center gap-1.5 text-[12px] font-bold text-muted-foreground">
                <SlidersHorizontal className="size-3.5" />
                Lanjutan
              </span>
              <ChevronDown
                className={cn(
                  "size-4 text-muted-foreground transition-transform",
                  openGroups.lanjutan && "rotate-180",
                )}
              />
            </button>
            {openGroups.lanjutan ? (
              <div className="flex flex-col gap-2.5 border-t border-border/60 px-3 py-2.5 text-[12px]">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex cursor-pointer items-center gap-2 font-medium text-foreground">
                      <Checkbox
                        checked={state.showPotensiWisataRaster}
                        onCheckedChange={(v) => patch({ showPotensiWisataRaster: !!v })}
                      />
                      Raster Potensi Wisata (10 m)
                    </label>
                    <DataStatusPill status="olahan" />
                  </div>
                  {state.showPotensiWisataRaster ? (
                    <div className="pl-6">
                      <div className="flex justify-between text-[10.5px] text-muted-foreground">
                        <span>Opasitas raster</span>
                        <span className="font-mono font-semibold text-foreground">
                          {Math.round(state.potensiWisataRasterOpacity * 100)}%
                        </span>
                      </div>
                      <Slider
                        value={[Math.round(state.potensiWisataRasterOpacity * 100)]}
                        min={15}
                        max={100}
                        step={5}
                        onValueChange={(v) =>
                          patch({ potensiWisataRasterOpacity: (v[0] ?? 70) / 100 })
                        }
                        className="mt-1"
                      />
                    </div>
                  ) : null}
                </div>

                <p className="text-[10.5px] leading-snug text-muted-foreground">
                  Raster <i>Fasilitas Umum</i> disimpan khusus di panel Admin karena makna nilai
                  diskritnya (0–10.000) masih menunggu verifikasi.
                </p>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </aside>
  );
}
