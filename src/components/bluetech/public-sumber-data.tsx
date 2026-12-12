"use client";

/**
 * Halaman publik "Sumber Data & Metode" (Spesifikasi 5.3 & 5.4).
 * Dibangkitkan langsung dari registry tunggal src/lib/sumber-data.ts &
 * src/lib/kesesuaian-pelabuhan.ts agar selalu sinkron dengan seluruh peta dan legenda.
 */

import {
  AlertTriangle,
  BookOpen,
  Database,
  ExternalLink,
  Scale,
  ShieldCheck,
  Users,
  Waves,
} from "lucide-react";
import {
  APP_METADATA_INFO,
  DATA_PROVENANCE_REGISTRY,
  OPEN_SOURCE_LICENSES,
  REFERENCE_CITATIONS,
} from "@/lib/sumber-data";
import {
  classDepthRangeLabel,
  PORT_CHART_DATUM,
  PORT_CHART_DATUM_FULL,
  PORT_SUITABILITY_CLASSES,
  PORT_SUITABILITY_DISCLAIMER,
  UKC_SCENARIO_LIST,
} from "@/lib/kesesuaian-pelabuhan";
import { NORMALIZED_GROUP_WEIGHTS, MCDA_PORT_SUITABILITY_NOTE } from "@/lib/analysis-engine";
import { DataStatusPill } from "./map-layer-panel";

export function PublicSumberData() {
  const anomalies = DATA_PROVENANCE_REGISTRY.filter((d) => d.qualityNote);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-7 px-4 py-7 md:px-6 md:py-9">
      {/* Kepala halaman */}
      <section className="flex flex-col gap-2">
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-ocean-500/12 px-3 py-1 text-[11.5px] font-semibold text-ocean-700 dark:text-ocean-200">
          <BookOpen className="size-3.5" />
          Transparansi Data, Metode Analisis &amp; Atribusi · Versi {APP_METADATA_INFO.version}
        </span>
        <h1 className="text-[23px] font-bold tracking-tight text-foreground md:text-[27px]">
          Sumber Data &amp; Metode — Bluetech
        </h1>
        <p className="max-w-3xl text-[13.5px] leading-relaxed text-muted-foreground">
          Halaman ini menjadi rujukan terbuka mengenai asal-usul setiap dataset, status data (
          <b>Data asli</b>, <b>Olahan</b>, atau <b>Simulasi</b>), metode klasifikasi{" "}
          <b>Kesesuaian Pelabuhan</b> dan <b>MCDA</b>, catatan kualitas data/anomali terbuka, serta
          atribusi dan lisensi pihak ketiga.
        </p>
      </section>

      {/* 1. Tujuan & Cakupan Wilayah */}
      <section className="pub-card grid gap-4 rounded-2xl p-5 md:grid-cols-2 md:p-6">
        <div>
          <h2 className="text-[16px] font-bold text-foreground">1. Tujuan &amp; Cakupan Wilayah</h2>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
            <b>Bluetech</b> dikembangkan sebagai proyek akhir mata kuliah <b>Proyek Konsultansi</b>{" "}
            untuk menyajikan analisis awal kesesuaian perairan pelabuhan berbasis batimetri,
            zonasi mitigasi bencana pesisir, dan potensi wisata di{" "}
            <b>{APP_METADATA_INFO.studyAreaName}</b>.
          </p>
        </div>
        <div className="flex flex-col gap-2 rounded-xl border border-border/70 bg-secondary/40 p-4 text-[12px]">
          <p>
            <b className="text-foreground">Batas Kotak Studi (3 GeoJSON + buffer 550 m):</b>
            <br />
            <span className="font-mono text-foreground/90">{APP_METADATA_INFO.studyAreaBbox}</span>
          </p>
          <p>
            <b className="text-foreground">Cakupan Survei Batimetri USV/DEM:</b>
            <br />
            <span className="font-mono text-foreground/90">{APP_METADATA_INFO.surveyAreaBbox}</span>
          </p>
          <p>
            <b className="text-foreground">Datum Vertikal Batimetri:</b>{" "}
            <span className="font-semibold text-primary">{PORT_CHART_DATUM_FULL}</span>
          </p>
        </div>
      </section>

      {/* 2. Tabel Sumber Data (dibangkitkan dari registry tunggal) */}
      <section className="pub-card flex flex-col gap-3 rounded-2xl p-5 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-[16.5px] font-bold text-foreground">
              <Database className="size-4.5 text-primary" />
              2. Daftar Sumber Data &amp; Status Provenance ({DATA_PROVENANCE_REGISTRY.length} Item)
            </h2>
            <p className="mt-0.5 text-[12.5px] text-muted-foreground">
              Satu sumber kebenaran dari <code className="text-[11px]">src/lib/sumber-data.ts</code>.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <DataStatusPill status="asli" />
            <DataStatusPill status="olahan" />
            <DataStatusPill status="simulasi" />
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-border/75">
          <table className="w-full border-collapse text-left text-[12px]">
            <thead className="bg-secondary/75 text-[11px] text-muted-foreground">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Dataset / Layer</th>
                <th className="px-3 py-2.5 font-semibold">Status</th>
                <th className="px-3 py-2.5 font-semibold">Penyedia &amp; Tahun</th>
                <th className="px-3 py-2.5 font-semibold">CRS &amp; Datum</th>
                <th className="px-3 py-2.5 font-semibold">Skrip / Metode</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {DATA_PROVENANCE_REGISTRY.map((d) => (
                <tr key={d.id} className="align-top hover:bg-secondary/35">
                  <td className="px-3 py-2.5">
                    <p className="font-semibold text-foreground">{d.name}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{d.source}</p>
                    {!d.publiclyShown ? (
                      <span className="mt-1 inline-block rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                        Disembunyikan di peta publik / Khusus Admin
                      </span>
                    ) : null}
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <DataStatusPill status={d.status} />
                  </td>
                  <td className="px-3 py-2.5 text-muted-foreground">
                    <p className="font-medium text-foreground/90">{d.provider}</p>
                    <p className="text-[11px]">{d.date}</p>
                  </td>
                  <td className="px-3 py-2.5 text-[11px] text-muted-foreground">
                    <p className="font-mono text-foreground/90">{d.crs}</p>
                    <p>{d.verticalDatum}</p>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[10.5px] text-muted-foreground">
                    {d.processingScript}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. Metode Pengolahan & Klasifikasi */}
      <section className="pub-card flex flex-col gap-4 rounded-2xl p-5 md:p-6">
        <h2 className="flex items-center gap-2 text-[16.5px] font-bold text-foreground">
          <Waves className="size-4.5 text-primary" />
          3. Metode Pengolahan &amp; Klasifikasi
        </h2>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-border/70 bg-secondary/35 p-4 text-[12.5px] leading-relaxed text-muted-foreground">
            <h3 className="text-[13.5px] font-bold text-foreground">
              A. Pra-Proses Batimetri (USV &amp; DEM)
            </h3>
            <p className="mt-1.5">
              Seluruh <b>8.909 titik</b> pemeruman USV (7.113 <code>QC=OK</code> + 1.796{" "}
              <code>QC=CHECK</code>, kolom <i>Bottom Elevation - Tide</i>) dan BigTIFF DEM 0,1 m
              direproyeksi dari UTM Zona 50S (<code>EPSG:32750</code>) ke <code>EPSG:4326</code>{" "}
              menggunakan skrip <code className="text-[11px]">scripts/prepare_bathymetry.mjs</code>.
              Elevasi negatif dikonversi ke kedalaman positif terhadap <b>{PORT_CHART_DATUM}</b>.
              Karena DEM diinterpolasi dari rangkaian pemeruman USV yang sama, selisih Excel vs DEM
              (<b>RMSE 1,12 cm</b> pada 886 sampel terhadap grid DEM 1 m; <b>1,33 cm</b> pada DEM
              0,1 m) merupakan <b>uji konsistensi internal antar berkas olahan</b>, bukan validasi
              independen terhadap pengukuran lapangan terpisah.
            </p>
          </div>

          <div className="rounded-xl border border-border/70 bg-secondary/35 p-4 text-[12.5px] leading-relaxed text-muted-foreground">
            <h3 className="text-[13.5px] font-bold text-foreground">
              B. Aturan Kesesuaian Pelabuhan (Draft + Gross UKC)
            </h3>
            <p className="mt-1.5">
              Suatu zona dinyatakan memenuhi syarat untuk kelas kapal tertentu apabila{" "}
              <b className="font-mono text-foreground">
                Kedalaman ({PORT_CHART_DATUM}) ≥ Draft maks. × (1 + UKC)
              </b>{" "}
              dengan tiga skenario gross UKC ({UKC_SCENARIO_LIST.map((s) => `${s.pct}%`).join(", ")}).
              Nilai GT hanya dicantumkan sebagai informasi tambahan (indikatif, belum bersumber) dan tidak menentukan kelas.
            </p>
          </div>

          <div className="rounded-xl border border-border/70 bg-secondary/35 p-4 text-[12.5px] leading-relaxed text-muted-foreground">
            <h3 className="text-[13.5px] font-bold text-foreground">
              C. Indikator &amp; Bobot MCDA (Ternormalisasi 100%)
            </h3>
            <p className="mt-1.5">
              Skenario Pariwisata: Batimetri{" "}
              <b>{Math.round(NORMALIZED_GROUP_WEIGHTS.pariwisata.batimetri * 100)}%</b>, Ekosistem{" "}
              {Math.round(NORMALIZED_GROUP_WEIGHTS.pariwisata.ekosistem * 100)}%, Oseanografi{" "}
              {Math.round(NORMALIZED_GROUP_WEIGHTS.pariwisata.oseanografi * 100)}%, Aksesibilitas{" "}
              {Math.round(NORMALIZED_GROUP_WEIGHTS.pariwisata.aksesibilitas * 100)}%, Kebencanaan{" "}
              {Math.round(NORMALIZED_GROUP_WEIGHTS.pariwisata.kebencanaan * 100)}%, Tata Ruang{" "}
              {Math.round(NORMALIZED_GROUP_WEIGHTS.pariwisata.tataRuang * 100)}%. Skenario Mitigasi:
              Kebencanaan{" "}
              <b>{Math.round(NORMALIZED_GROUP_WEIGHTS["mitigasi-bencana"].kebencanaan * 100)}%</b>,
              Batimetri{" "}
              <b>{Math.round(NORMALIZED_GROUP_WEIGHTS["mitigasi-bencana"].batimetri * 100)}%</b>,
              Oseanografi{" "}
              {Math.round(NORMALIZED_GROUP_WEIGHTS["mitigasi-bencana"].oseanografi * 100)}%, lainnya
              28%. {MCDA_PORT_SUITABILITY_NOTE}
            </p>
          </div>

          <div className="rounded-xl border border-border/70 bg-secondary/35 p-4 text-[12.5px] leading-relaxed text-muted-foreground">
            <h3 className="text-[13.5px] font-bold text-foreground">
              D. Penggunaan Data Pasang Surut
            </h3>
            <p className="mt-1.5">
              Data pasang surut 21 Nov – 20 Des 2026 (PT. Indonav Tech) divisualisasikan pada menu
              Mitigasi Bencana untuk pemantauan puncak pasang/surut. Data ini <b>belum</b> dipakai
              untuk mengubah kedalaman batimetri secara dinamis (*mode pasang*) karena offset datum{" "}
              <code>LLWS–LAT</code> dan makna kolom <code>EST</code> masih terbuka di{" "}
              <code>data/ANOMALI.md</code>.
            </p>
          </div>
        </div>

        {/* Ringkasan ambang kelas dari config tunggal */}
        <div className="overflow-x-auto rounded-xl border border-border/75">
          <table className="w-full border-collapse text-left text-[11.5px]">
            <thead className="bg-secondary/75 text-[10.5px] text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-semibold">Kategori Kesesuaian</th>
                <th className="px-3 py-2 font-semibold">Bin Draft</th>
                <th className="px-3 py-2 font-semibold">UKC 10%</th>
                <th className="px-3 py-2 font-semibold">UKC 15% (Default)</th>
                <th className="px-3 py-2 font-semibold">UKC 20%</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {PORT_SUITABILITY_CLASSES.map((cls) => (
                <tr key={cls.id}>
                  <td className="px-3 py-2 font-semibold text-foreground">{cls.category}</td>
                  <td className="px-3 py-2 font-mono">{cls.draftRangeLabel}</td>
                  <td className="px-3 py-2 font-mono">{classDepthRangeLabel(cls, 10)}</td>
                  <td className="px-3 py-2 font-mono font-semibold text-primary">
                    {classDepthRangeLabel(cls, 15)}
                  </td>
                  <td className="px-3 py-2 font-mono">{classDepthRangeLabel(cls, 20)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 4. Referensi & Catatan Kualitas Data */}
      <section className="grid gap-5 lg:grid-cols-2">
        <div className="pub-card flex flex-col gap-3 rounded-2xl p-5">
          <h2 className="flex items-center gap-2 text-[15.5px] font-bold text-foreground">
            <ShieldCheck className="size-4.5 text-primary" />
            4. Referensi Teknis &amp; Regulasi
          </h2>
          <div className="flex flex-col gap-2.5">
            {REFERENCE_CITATIONS.map((ref) => (
              <div key={ref.id} className="rounded-xl border border-border/70 bg-secondary/35 p-3 text-[12px]">
                <p className="font-bold text-foreground">{ref.title}</p>
                <p className="mt-1 leading-relaxed text-muted-foreground">{ref.scope}</p>
                <p className="mt-1.5 text-[10.5px] font-semibold text-primary">
                  Status: {ref.verificationStatus}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="pub-card flex flex-col gap-3 rounded-2xl p-5">
          <h2 className="flex items-center gap-2 text-[15.5px] font-bold text-foreground">
            <AlertTriangle className="size-4.5 text-amber-600" />
            5. Catatan Kualitas Data &amp; Anomali
          </h2>
          <ul className="flex flex-col gap-2 text-[12px]">
            {anomalies.map((a) => (
              <li key={a.id} className="rounded-xl border border-border/70 bg-secondary/35 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-foreground">{a.name}</span>
                  <DataStatusPill status={a.status} />
                </div>
                <p className="mt-1 leading-relaxed text-muted-foreground">{a.qualityNote}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 6. Lisensi & Atribusi */}
      <section className="pub-card flex flex-col gap-4 rounded-2xl p-5 md:p-6">
        <h2 className="flex items-center gap-2 text-[16px] font-bold text-foreground">
          <Scale className="size-4.5 text-primary" />
          6. Lisensi &amp; Atribusi Pihak Ketiga
        </h2>

        <div className="grid gap-3 text-[12px] text-muted-foreground sm:grid-cols-2">
          <div className="rounded-xl border border-border/70 bg-secondary/35 p-3.5">
            <p className="font-bold text-foreground">Peta Dasar &amp; Data Geospasial</p>
            <ul className="mt-1.5 flex list-disc flex-col gap-1 pl-4">
              <li>
                <a
                  href="https://www.openstreetmap.org/copyright"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                >
                  © OpenStreetMap contributors <ExternalLink className="size-3" />
                </a>{" "}
                (lisensi ODbL — tile jalan OSM, label tempat Peta Laut, dan titik atraksi).
              </li>
              <li>
                <b>Esri World Imagery</b> (Esri, Maxar, Earthstar Geographics — basemap satelit).
              </li>
              <li>
                <b>Copernicus Sentinel-2 L2A (ESA)</b> — ekstraksi masker daratan 10 m pada Mode Peta
                Laut.
              </li>
              <li>
                <b>PT. Indonav Tech</b> — penyedia data batimetri USV/DEM &amp; pasang surut, serta
                logo resmi Mitra Proyek Konsultansi.
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-border/70 bg-secondary/35 p-3.5">
            <p className="font-bold text-foreground">Pustaka Open-Source (dari package.json)</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {OPEN_SOURCE_LICENSES.map((lib) => (
                <span
                  key={lib.name}
                  title={lib.role}
                  className="rounded-lg border border-border/70 bg-card px-2 py-1 text-[11px] text-foreground"
                >
                  <b>{lib.name}</b> · <span className="text-muted-foreground">{lib.license}</span>
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Penafian, Keterbatasan Cakupan & Penanggung Jawab */}
        <div className="flex flex-col gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 text-[12px] text-amber-950 dark:text-amber-200">
          <p className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-300" />
            <span>
              <b>Batasan &amp; Penafian Wajib:</b> {PORT_SUITABILITY_DISCLAIMER}.
            </span>
          </p>
          <p className="border-t border-amber-500/20 pt-2 pl-6 text-[11.5px] leading-relaxed">
            <b>Keterbatasan Cakupan Survei:</b> Data batimetri USV/DEM dan klasifikasi Kesesuaian
            Pelabuhan hanya mencakup area survei seluas <b>365 × 360 m</b> (~13,15 Ha kotak batas;
            ~8,14 Ha piksel DEM valid) di depan Anjungan Pantai Losari, sehingga tidak mewakili
            kedalaman perairan Makassar di luar batas survei tersebut.
          </p>
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-amber-500/25 pt-2 text-[11.5px]">
            <span className="inline-flex items-center gap-1.5">
              <Users className="size-3.5" />
              <b>Penanggung Jawab:</b> {APP_METADATA_INFO.responsibleParty}
            </span>
            <span>
              <b>Versi:</b> {APP_METADATA_INFO.version} · <b>Pembaruan:</b>{" "}
              {APP_METADATA_INFO.lastUpdated}
            </span>
          </p>
        </div>
      </section>
    </div>
  );
}
