"use client";

/**
 * Halaman Admin — Kelola Kesesuaian Pelabuhan (Kawasan Pantai Losari).
 * - Menyimpan skenario UKC acuan & catatan evaluasi pengelola ke database (/api/settings)
 * - Menampilkan peta pemeriksaan area survei (fit 365 x 360 m + batas "Area survei")
 * - Menyajikan tabel perbandingan luas (Ha & %) UKC 10% / 15% / 20% + ekspor CSV
 * - Menyediakan panel Analisis Indikator Batimetri & Sensitivitas Monte Carlo (/api/mcda)
 *   yang langsung dapat dijalankan oleh Admin terautentikasi.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Anchor,
  Crosshair,
  Download,
  Loader2,
  Save,
  Ship,
  SlidersHorizontal,
} from "lucide-react";
import {
  fetchBathySoundings,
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
  UKC_SCENARIO_LIST,
  UKC_SCENARIOS,
  type PortClickQueryResult,
  type PortSuitabilityGridData,
  type UkcScenarioKey,
} from "@/lib/kesesuaian-pelabuhan";
import { LOSARI_SURVEY_BATHY_CENTER } from "@/lib/losari-data";
import { downloadBlob } from "@/lib/analysis-engine";
import { LosariMapNoSsr, type LosariBasemap } from "./losari-map-loader";
import {
  BathymetryLegendSection,
  PortSuitabilityLegendSection,
} from "./bathymetry-layers";
import { PortClickInfoCard } from "./public-pelabuhan";
import { LosariAnalysisPanel } from "./losari-analysis-panel";
import { Card, PageHeader } from "./page-ui";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const SURVEY_AREA_BOUNDS: [[number, number], [number, number]] = [
  [-5.141743, 119.40168],
  [-5.138477, 119.404962],
];

const SURVEY_OUTLINE = {
  bounds: SURVEY_AREA_BOUNDS,
  label: "Area survei",
};

function parseUkcSetting(raw: string | undefined): UkcScenarioKey {
  if (raw === "10") return 10;
  if (raw === "20") return 20;
  return 15;
}

export function KesesuaianPelabuhanAdminView() {
  const { toast } = useToast();
  const [grid, setGrid] = useState<PortSuitabilityGridData | null>(null);
  const [soundings, setSoundings] = useState<SoundingTuple[]>([]);
  const [ukcPct, setUkcPct] = useState<UkcScenarioKey>(15);
  const [defaultUkc, setDefaultUkc] = useState<UkcScenarioKey>(15);
  const [catatanAdmin, setCatatanAdmin] = useState("");
  const [saving, setSaving] = useState(false);
  const [basemap, setBasemap] = useState<LosariBasemap>("nautical");
  const [suitOpacity, setSuitOpacity] = useState(0.72);
  const [showContours, setShowContours] = useState(true);
  const [showSoundings, setShowSoundings] = useState(true);
  const [clickedCoord, setClickedCoord] = useState<{ lat: number; lon: number } | null>(null);
  const [focus, setFocus] = useState<{ lat: number; lon: number; zoom?: number; seq: number } | null>(
    null,
  );

  useEffect(() => {
    let mounted = true;
    Promise.all([
      fetchPortSuitabilityData(),
      fetchBathySoundings(),
      fetch("/api/settings", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ])
      .then(([g, snd, setResp]) => {
        if (!mounted) return;
        setGrid(g);
        setSoundings(snd.allPoints ?? snd.levels.z18);
        const s = setResp?.settings as Record<string, string> | undefined;
        if (s) {
          const parsedUkc = parseUkcSetting(s.portDefaultUkc);
          setDefaultUkc(parsedUkc);
          setUkcPct(parsedUkc);
          if (typeof s.portAdminNote === "string") setCatatanAdmin(s.portAdminNote);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const bathyControl = useMemo<BathymetryControlState>(
    () => ({
      enabled: showContours || showSoundings,
      showShading: false,
      showContours,
      showSoundings,
      opacity: 0.7,
    }),
    [showContours, showSoundings],
  );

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

  const focusSurvey = useCallback(() => {
    setFocus({
      lat: LOSARI_SURVEY_BATHY_CENTER[0],
      lon: LOSARI_SURVEY_BATHY_CENTER[1],
      zoom: 17,
      seq: Date.now(),
    });
  }, []);

  const handleSaveSettings = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          settings: {
            portDefaultUkc: String(defaultUkc),
            portAdminNote: catatanAdmin.trim(),
          },
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast({
          title: "Gagal menyimpan pengaturan",
          description: err?.error || "Periksa koneksi atau sesi login Admin.",
        });
        return;
      }
      setUkcPct(defaultUkc);
      toast({
        title: "Pengaturan Kesesuaian Pelabuhan disimpan",
        description: `Acuan UKC ${defaultUkc}% dan catatan pengelola berhasil disimpan ke database.`,
      });
    } catch {
      toast({
        title: "Koneksi gagal",
        description: "Tidak dapat menghubungi server saat menyimpan pengaturan.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    if (!grid) return;
    const rows = [
      [
        "Kelas Kesesuaian",
        "Rentang Draft",
        "Ambang UKC 10%",
        "Luas UKC 10% (Ha)",
        "Persen UKC 10% (%)",
        "Ambang UKC 15%",
        "Luas UKC 15% (Ha)",
        "Persen UKC 15% (%)",
        "Ambang UKC 20%",
        "Luas UKC 20% (Ha)",
        "Persen UKC 20% (%)",
        "Perkiraan GT (Indikatif Belum Bersumber)",
      ],
    ];
    for (const cls of PORT_SUITABILITY_CLASSES) {
      const s10 = grid.scenarios["10"].classes.find((c) => c.id === cls.id);
      const s15 = grid.scenarios["15"].classes.find((c) => c.id === cls.id);
      const s20 = grid.scenarios["20"].classes.find((c) => c.id === cls.id);
      rows.push([
        cls.category,
        cls.draftRangeLabel,
        classDepthRangeLabel(cls, 10),
        String(s10?.areaHa ?? 0),
        String(s10?.pct ?? 0),
        classDepthRangeLabel(cls, 15),
        String(s15?.areaHa ?? 0),
        String(s15?.pct ?? 0),
        classDepthRangeLabel(cls, 20),
        String(s20?.areaHa ?? 0),
        String(s20?.pct ?? 0),
        cls.gtInfo,
      ]);
    }
    const csv = rows
      .map((r) => r.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(","))
      .join("\n");
    downloadBlob("rekap-kesesuaian-pelabuhan-losari.csv", csv, "text/csv;charset=utf-8");
    toast({
      title: "Rekap CSV diunduh",
      description: "Tabel luas (Ha & %) dan ambang UKC 10/15/20% siap dipakai di laporan.",
    });
  };

  return (
    <div className="flex flex-col gap-5 p-5 pb-12 md:p-6">
      <PageHeader
        icon={Anchor}
        title="Kelola Kesesuaian Pelabuhan"
        subtitle={`Pemeriksaan kedalaman batimetri (${PORT_CHART_DATUM_FULL}), skenario UKC 10/15/20%, analisis Monte Carlo, & ekspor rekap`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={focusSurvey} className="gap-1.5">
              <Crosshair className="size-3.5" />
              Zoom Area Survei
            </Button>
            <Button size="sm" onClick={handleExportCsv} disabled={!grid} className="gap-1.5">
              <Download className="size-3.5" />
              Ekspor Rekap CSV
            </Button>
          </div>
        }
      />

      {/* Pengaturan Pengelola & Catatan Evaluasi (tersimpan ke /api/settings) */}
      <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
        <Card title="Pengaturan Acuan & Catatan Pengelola">
          <p className="-mt-2 mb-3 text-[11.5px] text-muted-foreground">
            Tersimpan ke database server (AppSetting) — ambang kelas dikelola terpusat di{" "}
            <code>src/lib/kesesuaian-pelabuhan.ts</code>.
          </p>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-[12.5px] font-semibold text-foreground">
                Skenario Gross UKC Acuan Pengelola
              </label>
              <div className="grid grid-cols-3 gap-2">
                {UKC_SCENARIO_LIST.map((sc) => (
                  <button
                    key={sc.pct}
                    type="button"
                    onClick={() => {
                      setDefaultUkc(sc.pct);
                      setUkcPct(sc.pct);
                    }}
                    className={cn(
                      "rounded-xl border px-3 py-2 text-left transition-colors",
                      defaultUkc === sc.pct
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-card text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <p className="text-[13px] font-bold">{sc.pct}%</p>
                    <p className="text-[10.5px] leading-tight">
                      {sc.pct === 10 ? "Optimistis" : sc.pct === 15 ? "Standar" : "Konservatif"}
                    </p>
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-muted-foreground">
                Rujukan: {UKC_SCENARIOS[defaultUkc].source}
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="port-admin-note" className="text-[12.5px] font-semibold text-foreground">
                Catatan Evaluasi / Tindak Lanjut Pengelola
              </label>
              <textarea
                id="port-admin-note"
                rows={3}
                maxLength={500}
                value={catatanAdmin}
                onChange={(e) => setCatatanAdmin(e.target.value)}
                placeholder="Contoh: Area terdalam 4,17 m LLWS cocok untuk perahu wisata & kapal pesisir kecil; perlu survei tambahan ke arah barat untuk kapal besar."
                className="rounded-xl border border-border bg-background px-3 py-2 text-[12.5px] outline-none focus:border-primary"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-muted-foreground">
                {catatanAdmin.length} / 500 karakter
              </span>
              <Button size="sm" onClick={handleSaveSettings} disabled={saving} className="gap-1.5">
                {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
                {saving ? "Menyimpan..." : "Simpan Pengaturan"}
              </Button>
            </div>
          </div>
        </Card>

        {/* Ringkasan Statistik Luas Area Survei */}
        <Card title="Ringkasan Cakupan & Luas Kelas Aktif">
          <p className="-mt-2 mb-3 text-[11.5px] text-muted-foreground">
            Skenario ditampilkan: <b>UKC {ukcPct}%</b> · Total piksel DEM valid{" "}
            <b>{grid?.totalValidAreaHa ?? 8.14} Ha</b> (kotak survei 13,15 Ha).
          </p>
          <div className="flex flex-col gap-2">
            {PORT_SUITABILITY_CLASSES.map((cls) => {
              const st = grid?.scenarios[String(ukcPct) as "10" | "15" | "20"].classes.find(
                (c) => c.id === cls.id,
              );
              return (
                <div
                  key={cls.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-secondary/30 px-3 py-2 text-[12px]"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="size-3 shrink-0 rounded-[3px] border border-black/15"
                      style={{ backgroundColor: cls.color }}
                    />
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-foreground">{cls.category}</p>
                      <p className="font-mono text-[10.5px] text-muted-foreground">
                        {cls.draftRangeLabel} · {classDepthRangeLabel(cls, ukcPct)}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right font-mono">
                    <p className="font-bold text-foreground">{st ? `${st.areaHa} Ha` : "—"}</p>
                    <p className="text-[10.5px] text-muted-foreground">{st ? `${st.pct}%` : ""}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {/* Peta Pemeriksaan Kesesuaian Pelabuhan + Info Klik */}
      <Card title="Peta Pemeriksaan Kesesuaian Perairan & Batimetri">
        <p className="-mt-2 mb-3 text-[12px] text-muted-foreground">
          Cakupan survei: 365 x 360 m di depan Anjungan Pantai Losari — klik titik pada peta untuk
          uji query kedalaman &amp; kelas kapal.
        </p>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {UKC_SCENARIO_LIST.map((sc) => (
              <button
                key={sc.pct}
                type="button"
                onClick={() => setUkcPct(sc.pct)}
                className={cn(
                  "rounded-lg border px-2.5 py-1 text-[11.5px] font-semibold transition-colors",
                  ukcPct === sc.pct
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                UKC {sc.pct}%
              </button>
            ))}
            <span className="mx-1 h-4 w-px bg-border" />
            {(
              [
                { id: "nautical", label: "Mode Peta Laut" },
                { id: "standard", label: "OSM" },
                { id: "satelit", label: "Satelit (Esri)" },
              ] as const
            ).map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setBasemap(b.id)}
                className={cn(
                  "rounded-lg border px-2.5 py-1 text-[11.5px] font-semibold transition-colors",
                  basemap === b.id
                    ? "border-ocean-700 bg-ocean-700 text-white"
                    : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                {b.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11.5px] text-muted-foreground">
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={showContours}
                onChange={(e) => setShowContours(e.target.checked)}
                className="accent-primary"
              />
              Kontur 0,5 m
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={showSoundings}
                onChange={(e) => setShowSoundings(e.target.checked)}
                className="accent-primary"
              />
              Soundings USV
            </label>
            <label className="inline-flex items-center gap-1.5">
              <SlidersHorizontal className="size-3.5" />
              <span>Opasitas {Math.round(suitOpacity * 100)}%</span>
              <input
                type="range"
                min={0.2}
                max={1}
                step={0.05}
                value={suitOpacity}
                onChange={(e) => setSuitOpacity(Number(e.target.value))}
                className="w-20 accent-primary"
              />
            </label>
          </div>
        </div>

        <LosariMapNoSsr
          height="500px"
          basemap={basemap}
          onBasemapChange={setBasemap}
          bathymetry={bathyControl}
          portSuitability={{
            enabled: true,
            ukcPct,
            opacity: suitOpacity,
          }}
          fitBounds={SURVEY_AREA_BOUNDS}
          fitMaxZoom={18}
          surveyOutline={SURVEY_OUTLINE}
          focus={focus}
          pickedPoint={clickedCoord}
          onMapClick={(lat, lon) => setClickedCoord({ lat, lon })}
          bottomRightSlot={
            <div className="flex flex-col gap-2">
              <PortSuitabilityLegendSection ukcPct={ukcPct} />
              {(showContours || showSoundings) && (
                <BathymetryLegendSection
                  compact
                  showContours={showContours}
                  showSoundings={showSoundings}
                />
              )}
            </div>
          }
        />

        <div className="mt-4">
          <PortClickInfoCard result={clickResult} />
        </div>
      </Card>

      {/* Tabel Perbandingan Ambang & Luas 3 Skenario UKC */}
      <Card title="Matriks Klasifikasi & Perbandingan 3 Skenario Gross UKC">
        <p className="-mt-2 mb-3 text-[12px] text-muted-foreground">
          Aturan deterministik berbasis draft kapal + UKC ({PORT_CHART_DATUM}); kolom GT hanya
          indikatif (belum bersumber).
        </p>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[12px]">
            <thead>
              <tr className="border-b border-border text-[11px] text-muted-foreground">
                <th className="py-2 pr-3 font-semibold">Kategori</th>
                <th className="py-2 pr-3 font-semibold">Rentang Draft</th>
                <th className="py-2 pr-3 font-semibold">UKC 10% (Ha / %)</th>
                <th className="py-2 pr-3 font-semibold text-primary">UKC 15% (Ha / %)</th>
                <th className="py-2 pr-3 font-semibold">UKC 20% (Ha / %)</th>
                <th className="py-2 font-semibold">Perkiraan GT (Indikatif, Belum Bersumber)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {PORT_SUITABILITY_CLASSES.map((cls) => {
                const s10 = grid?.scenarios["10"].classes.find((c) => c.id === cls.id);
                const s15 = grid?.scenarios["15"].classes.find((c) => c.id === cls.id);
                const s20 = grid?.scenarios["20"].classes.find((c) => c.id === cls.id);
                return (
                  <tr key={cls.id}>
                    <td className="py-2 pr-3 font-semibold text-foreground">
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="size-2.5 shrink-0 rounded-[2px] border border-black/15"
                          style={{ backgroundColor: cls.color }}
                        />
                        {cls.category}
                      </span>
                    </td>
                    <td className="py-2 pr-3 font-mono text-[11px]">{cls.draftRangeLabel}</td>
                    <td className="py-2 pr-3 font-mono text-[11px]">
                      {s10 ? `${s10.areaHa} Ha (${s10.pct}%)` : "—"}
                    </td>
                    <td className="py-2 pr-3 font-mono text-[11px] font-semibold text-primary">
                      {s15 ? `${s15.areaHa} Ha (${s15.pct}%)` : "—"}
                    </td>
                    <td className="py-2 pr-3 font-mono text-[11px]">
                      {s20 ? `${s20.areaHa} Ha (${s20.pct}%)` : "—"}
                    </td>
                    <td className="py-2 text-[11px] text-muted-foreground">{cls.gtInfo}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-950 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
          <span>
            <b>Penafian:</b> {PORT_SUITABILITY_DISCLAIMER}.
          </span>
        </p>
      </Card>

      {/* Analisis Indikator Batimetri & Monte Carlo Server (/api/mcda) — langsung aktif di Admin */}
      <div>
        <div className="mb-2 flex items-center gap-2 text-[12px] font-semibold text-muted-foreground">
          <Ship className="size-4 text-primary" />
          Analisis Sensitivitas MCDA Monte Carlo (aktif penuh karena Anda masuk sebagai Admin)
        </div>
        <LosariAnalysisPanel
          onFocusPoint={(lat, lon, zoom) => setFocus({ lat, lon, zoom, seq: Date.now() })}
        />
      </div>
    </div>
  );
}
