"use client";

/**
 * Panel Analisis Kesesuaian & Indikator Batimetri — Kawasan Pantai Losari.
 * Menggunakan 389 sel batimetri NYATA (seluruh 8.909 titik USV + DEM Apache Makassar, datum LLWS)
 * dengan bobot ternormalisasi (total 100%) dan analisis sensitivitas Monte Carlo (/api/mcda).
 */

import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Compass,
  Info,
  Loader2,
  MapPin,
  ShieldAlert,
  Waves,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  CRITERIA_GROUPS,
  LOSARI_DEPTH_CLASSES,
  MCDA_PORT_SUITABILITY_NOTE,
  runLosariBathymetryAnalysis,
  type RealBathyCell,
} from "@/lib/analysis-engine";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";

interface BathySummaryPayload {
  datum: string;
  datumFull: string;
  surveyAreaHa: number;
  sources: {
    excel: { usedPoints?: number; usedQcOk: number; totalRows: number; depthMinM: number; depthMeanM: number; depthMaxM: number };
    crossCheck: { maeM: number | null; rmseM: number | null };
  };
  depthClasses: {
    id: string;
    label: string;
    color: string;
    scoreWisata: number;
    scoreMitigasi: number;
    excelPoints: number;
    excelPct: number;
  }[];
  indicatorSummary: {
    validGridCells: number;
    meanDepthM: number;
    meanSlopeDeg: number;
    avgScoreWisata: number;
    avgScoreMitigasi: number;
  };
  indicatorCells: RealBathyCell[];
}

interface McdaSensitivityResult {
  engine: string;
  nIter: number;
  nCells: number;
  global: { mean: number; std: number; ci95: number; s1ShareMean: number };
  stabilityMean: number;
  sensitivity: { id: string; label: string; sens: number; norm: number }[];
  dataProvenance?: { real: string[]; simulated: string[] };
}

export function LosariAnalysisPanel({
  onFocusPoint,
}: {
  onFocusPoint?: (lat: number, lon: number, zoom?: number) => void;
}) {
  const [summary, setSummary] = useState<BathySummaryPayload | null>(null);
  const [mode, setMode] = useState<"pariwisata" | "mitigasi-bencana">("pariwisata");
  const [kedalamanMin, setKedalamanMin] = useState<number>(1.5);
  const [mcdaLoading, setMcdaLoading] = useState(false);
  const [mcdaResult, setMcdaResult] = useState<McdaSensitivityResult | null>(null);
  const [mcdaError, setMcdaError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    fetch("/data/batimetri/bathy_summary.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (mounted && d) setSummary(d as BathySummaryPayload);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const result = useMemo(() => {
    if (!summary?.indicatorCells?.length) return null;
    return runLosariBathymetryAnalysis(mode, summary.indicatorCells, kedalamanMin);
  }, [summary, mode, kedalamanMin]);

  const runSensitivity = async () => {
    setMcdaLoading(true);
    setMcdaError(null);
    try {
      const res = await fetch("/api/mcda", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ configId: mode, kedalamanMin, nIter: 2000 }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        throw new Error(
          "Simulasi Monte Carlo di server (/api/mcda) memerlukan login Admin. Ringkasan skor indikator batimetri di atas tetap dapat dilihat secara terbuka.",
        );
      }
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setMcdaResult(data as McdaSensitivityResult);
    } catch (e) {
      setMcdaError(e instanceof Error ? e.message : "Gagal menjalankan analisis sensitivitas.");
    } finally {
      setMcdaLoading(false);
    }
  };

  if (!summary || !result) {
    return (
      <section className="pub-card rounded-2xl p-5">
        <p className="text-[13px] text-muted-foreground">Memuat modul analisis indikator batimetri...</p>
      </section>
    );
  }

  const groupRows = CRITERIA_GROUPS.map((g) => ({
    id: g.id,
    label: g.label,
    pct: Math.round((result.groupWeights[g.id] ?? 0) * 100),
    isReal: g.id === "batimetri",
  }));

  return (
    <section className="pub-card flex flex-col gap-5 rounded-2xl p-5 md:p-6">
      {/* Kepala panel analisis */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border/70 pb-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-ocean-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-ocean-700 dark:text-ocean-200">
            <Waves className="size-3.5" />
            Indikator Batimetri Nyata · Datum {summary.datum}
          </span>
          <h2 className="mt-1.5 text-[17px] font-bold tracking-tight text-foreground">
            Analisis Kesesuaian &amp; Sensitivitas Berbasis Indikator Batimetri
          </h2>
          <p className="mt-0.5 max-w-3xl text-[12.5px] leading-relaxed text-muted-foreground">
            Menggabungkan kedalaman &amp; kemiringan dasar laut <b>nyata</b> ({(summary.sources.excel.usedPoints ?? summary.sources.excel.totalRows).toLocaleString("id-ID")} titik
            USV &amp; DEM 0,1 m, area survei {summary.surveyAreaHa} Ha) ke dalam bobot MCDA ternormalisasi (total 100%).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setMode("pariwisata");
              setKedalamanMin(1.5);
              setMcdaResult(null);
            }}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[12px] font-semibold transition-colors",
              mode === "pariwisata"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            <Compass className="size-3.5" />
            Pariwisata Bahari
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("mitigasi-bencana");
              setKedalamanMin(0.5);
              setMcdaResult(null);
            }}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[12px] font-semibold transition-colors",
              mode === "mitigasi-bencana"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            <ShieldAlert className="size-3.5" />
            Mitigasi Bencana
          </button>
        </div>
      </div>

      {/* Ringkasan KPI + Slider Kedalaman Minimum */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border/70 bg-secondary/40 p-3.5">
          <p className="text-[11px] font-semibold text-muted-foreground">Skor Rata-rata Total</p>
          <p className="mt-1 text-[22px] font-bold text-foreground tabular-nums">
            {result.meanScore} <span className="text-[12px] font-normal text-muted-foreground">/ 100</span>
          </p>
          <p className="text-[11px] text-muted-foreground">Dari {result.validCells} sel survei nyata</p>
        </div>

        <div className="rounded-xl border border-primary/30 bg-primary/[0.05] p-3.5">
          <p className="text-[11px] font-semibold text-primary">Skor Indikator Batimetri (Nyata)</p>
          <p className="mt-1 text-[22px] font-bold text-foreground tabular-nums">
            {result.meanBathyScore} <span className="text-[12px] font-normal text-muted-foreground">/ 100</span>
          </p>
          <p className="text-[11px] text-muted-foreground">
            Rata-rata kedalaman {summary.indicatorSummary.meanDepthM} m · lereng {summary.indicatorSummary.meanSlopeDeg}°
          </p>
        </div>

        <div className="rounded-xl border border-border/70 bg-secondary/40 p-3.5">
          <p className="text-[11px] font-semibold text-muted-foreground">Proporsi Kelas S1 + S2</p>
          <p className="mt-1 text-[22px] font-bold text-reef-600 dark:text-reef-300 tabular-nums">
            {((result.stats[0]?.pct ?? 0) + (result.stats[1]?.pct ?? 0)).toFixed(1)}%
          </p>
          <p className="text-[11px] text-muted-foreground">
            S1: {(result.stats[0]?.pct ?? 0).toFixed(1)}% · S2: {(result.stats[1]?.pct ?? 0).toFixed(1)}%
          </p>
        </div>

        <div className="rounded-xl border border-border/70 bg-secondary/40 p-3.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
            <span>Ambang Kedalaman Min.</span>
            <span className="font-mono text-foreground">{kedalamanMin.toFixed(1)} m</span>
          </div>
          <Slider
            value={[kedalamanMin]}
            min={0.5}
            max={3.5}
            step={0.5}
            onValueChange={(v) => setKedalamanMin(v[0] ?? 1.5)}
            className="mt-3"
          />
          <p className="mt-2 text-[10.5px] text-muted-foreground">Geser untuk menguji sensitivitas kedalaman</p>
        </div>
      </div>

      {/* Kolom kiri: Bobot Indikator & Kelas Kedalaman | Kolom kanan: Distribusi Kelas & 5 Kandidat */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Bobot ternormalisasi + Kelas kedalaman */}
        <div className="flex flex-col gap-4">
          <div className="rounded-xl border border-border/70 p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-[13.5px] font-bold text-foreground">Bobot Kelompok Indikator (Total 100%)</h3>
              <span className="rounded-full bg-reef-500/12 px-2 py-0.5 text-[10.5px] font-semibold text-reef-700 dark:text-reef-200">
                Ternormalisasi
              </span>
            </div>
            <div className="mt-3 flex flex-col gap-2">
              {groupRows.map((g) => (
                <div key={g.id} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                      {g.label}
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5 text-[9.5px] font-semibold",
                          g.isReal
                            ? "bg-ocean-500/15 text-ocean-700 dark:text-ocean-200"
                            : "bg-secondary text-muted-foreground",
                        )}
                      >
                        {g.isReal ? "Data Nyata USV+DEM" : "Model Pendekatan"}
                      </span>
                    </span>
                    <span className="font-mono font-bold text-foreground">{g.pct}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className={cn("h-full rounded-full", g.isReal ? "bg-primary" : "bg-muted-foreground/45")}
                      style={{ width: `${g.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-border/70 p-4">
            <h3 className="text-[13.5px] font-bold text-foreground">
              Skor Indikator per Kelas Kedalaman (Datum LLWS)
            </h3>
            <div className="mt-2.5 overflow-x-auto">
              <table className="w-full border-collapse text-left text-[11.5px]">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="py-1.5 pr-2 font-semibold">Kelas Kedalaman</th>
                    <th className="py-1.5 pr-2 font-semibold">Titik USV</th>
                    <th className="py-1.5 font-semibold">
                      Skor ({mode === "pariwisata" ? "Wisata" : "Mitigasi"})
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {LOSARI_DEPTH_CLASSES.map((cls) => {
                    const stat = summary.depthClasses.find((d) => d.id === cls.id);
                    const scoreVal = mode === "pariwisata" ? cls.scoreWisata : cls.scoreMitigasi;
                    return (
                      <tr key={cls.id}>
                        <td className="py-1.5 pr-2 font-medium text-foreground">
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className="size-2.5 shrink-0 rounded-[3px] border border-black/15"
                              style={{ backgroundColor: cls.color }}
                            />
                            {cls.label}
                          </span>
                        </td>
                        <td className="py-1.5 pr-2 font-mono text-muted-foreground">
                          {stat ? `${stat.excelPoints.toLocaleString("id-ID")} (${stat.excelPct}%)` : "—"}
                        </td>
                        <td className="py-1.5 font-mono font-bold text-foreground">{scoreVal}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Distribusi Kelas S1-N & 5 Kandidat Lokasi Terbaik */}
        <div className="flex flex-col gap-4">
          <div className="rounded-xl border border-border/70 p-4">
            <h3 className="text-[13.5px] font-bold text-foreground">Distribusi Hasil Kesesuaian</h3>
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {result.stats.map((s) => (
                <div key={s.kelas} className="rounded-lg border border-border/60 bg-secondary/35 p-2.5">
                  <div className="flex items-center gap-1.5">
                    <span className="size-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                    <span className="text-[12px] font-bold text-foreground">{s.kelas}</span>
                  </div>
                  <p className="mt-1 font-mono text-[16px] font-bold text-foreground">
                    {s.pct.toFixed(1)}%
                  </p>
                  <p className="text-[10px] text-muted-foreground">{s.label}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-border/70 p-4">
            <h3 className="text-[13.5px] font-bold text-foreground">
              Peringkat 5 Titik Kandidat Terbaik (Area Survei Batimetri)
            </h3>
            <div className="mt-2.5 flex flex-col gap-2">
              {result.candidates.map((c) => (
                <div
                  key={c.rank}
                  className="flex items-start justify-between gap-2.5 rounded-lg border border-border/60 bg-secondary/30 p-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-primary/15 px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-primary">
                        #{c.rank}
                      </span>
                      <span className="text-[12.5px] font-bold text-foreground">
                        Skor {c.score} ({c.kelas})
                      </span>
                      <span className="font-mono text-[11px] text-ocean-700 dark:text-ocean-200">
                        · {c.depth.toFixed(2)} m LLWS
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{c.rekomendasi}</p>
                    <p className="mt-0.5 font-mono text-[10px] text-muted-foreground/85">
                      {Math.abs(c.lat).toFixed(5)}° LS, {c.lon.toFixed(5)}° BT
                    </p>
                  </div>
                  {onFocusPoint ? (
                    <button
                      type="button"
                      onClick={() => onFocusPoint(c.lat, c.lon, 17)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border bg-card px-2 py-1 text-[11px] font-semibold text-primary hover:bg-secondary"
                    >
                      <MapPin className="size-3" />
                      Fokus
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Analisis Sensitivitas Monte Carlo (/api/mcda -> Python NumPy atau fallback TS) */}
      <div className="rounded-xl border border-border/80 bg-secondary/25 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-[14px] font-bold text-foreground">
              <BarChart3 className="size-4 text-primary" />
              Analisis Sensitivitas Monte Carlo (2.000 Iterasi · /api/mcda)
            </h3>
            <p className="mt-0.5 text-[12px] text-muted-foreground">
              Menguji kestabilan peringkat kesesuaian terhadap ketidakpastian data (σ = 4,0) serta kontribusi indikator batimetri.
            </p>
          </div>
          <button
            type="button"
            disabled={mcdaLoading}
            onClick={runSensitivity}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-3.5 py-2 text-[12.5px] font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {mcdaLoading ? <Loader2 className="size-4 animate-spin" /> : <Activity className="size-4" />}
            {mcdaLoading ? "Menghitung..." : "Jalankan Sensitivitas"}
          </button>
        </div>

        {mcdaError ? (
          <p className="mt-3 rounded-lg bg-destructive/10 p-2.5 text-[12px] text-destructive">{mcdaError}</p>
        ) : null}

        {mcdaResult ? (
          <div className="mt-4 flex flex-col gap-3">
            <div className="grid gap-2.5 sm:grid-cols-3">
              <div className="rounded-lg border border-border/60 bg-card p-3">
                <p className="text-[11px] text-muted-foreground">Skor Rata-rata ± CI 95%</p>
                <p className="mt-0.5 font-mono text-[15px] font-bold text-foreground">
                  {mcdaResult.global.mean.toFixed(1)} ± {mcdaResult.global.ci95.toFixed(2)}
                </p>
              </div>
              <div className="rounded-lg border border-border/60 bg-card p-3">
                <p className="text-[11px] text-muted-foreground">Stabilitas Kelas Dominan</p>
                <p className="mt-0.5 font-mono text-[15px] font-bold text-reef-600 dark:text-reef-300">
                  {(mcdaResult.stabilityMean * 100).toFixed(1)}%
                </p>
              </div>
              <div className="rounded-lg border border-border/60 bg-card p-3">
                <p className="text-[11px] text-muted-foreground">Mesin Komputasi</p>
                <p className="mt-0.5 flex items-center gap-1 text-[12px] font-semibold text-foreground">
                  <CheckCircle2 className="size-3.5 shrink-0 text-reef-600" />
                  <span className="truncate">{mcdaResult.engine}</span>
                </p>
              </div>
            </div>

            <div className="h-[220px] w-full rounded-lg border border-border/60 bg-card p-3">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={mcdaResult.sensitivity.slice(0, 8)}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 10, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                  <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 10.5 }} unit="%" />
                  <YAxis type="category" dataKey="label" width={145} tick={{ fontSize: 10.5 }} />
                  <RechartsTooltip
                    formatter={(v: number) => [`${v.toFixed(1)}%`, "Indeks Sensitivitas"]}
                    contentStyle={{ borderRadius: "10px", fontSize: "12px" }}
                  />
                  <Bar dataKey="norm" radius={[0, 6, 6, 0]}>
                    {mcdaResult.sensitivity.slice(0, 8).map((entry) => (
                      <Cell
                        key={entry.id}
                        fill={
                          entry.id === "kedalaman" || entry.id === "kemiringan"
                            ? "#0f507a"
                            : "#79bcdb"
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        ) : null}
      </div>

      {/* Transparansi data nyata vs simulasi + relasi terhadap Kesesuaian Pelabuhan */}
      <div className="flex flex-col gap-2 rounded-xl border border-info/25 bg-info/8 p-3.5 text-[11.5px] leading-relaxed text-muted-foreground">
        <div className="flex items-start gap-2">
          <Info className="mt-0.5 size-4 shrink-0 text-info" />
          <p>
            <b>Keterbukaan sumber data analisis:</b> Indikator <b>Kedalaman Perairan</b> dan{" "}
            <b>Kemiringan Dasar</b> (<span className="font-semibold text-reef-700 dark:text-reef-300">Data Asli</span>)
            dihitung langsung dari batimetri survei USV &amp; DEM Pantai Losari — PT. Indonav Tech
            (cakupan survei terbatas 365 × 360 m, datum LLWS; uji konsistensi internal Excel vs DEM{" "}
            {summary.sources.crossCheck.rmseM !== null ? `${(summary.sources.crossCheck.rmseM * 100).toFixed(1)} cm` : "—"}, bukan validasi independen).
            Sepuluh indikator pelengkap lainnya (gelombang, arus, angin, ekosistem, jarak pantai/pelabuhan,
            akses, risiko, garis pantai, tata ruang) berstatus{" "}
            <span className="font-semibold text-amber-700 dark:text-amber-300">Simulasi</span>{" "}
            karena belum tersedia lapisan spasial lokal 15 m di folder data.
          </p>
        </div>
        <p className="border-t border-info/20 pt-2 pl-6 text-[11px] text-muted-foreground">
          <b>Relasi dengan Kesesuaian Pelabuhan:</b> {MCDA_PORT_SUITABILITY_NOTE}
        </p>
      </div>
    </section>
  );
}
