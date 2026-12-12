"use client";

/* Menu BERANDA — disusun sesuai spesifikasi antarmuka publik:
   1. Paling atas: ringkasan yang menjelaskan apa itu Bluetech (Kawasan Pantai
      Losari) beserta daftar ringkasan seluruh menu yang tersedia.
   2. Di bawahnya: ringkasan isi nyata dari seluruh menu lainnya (Peta Interaktif,
      Zona Potensial Wisata, Mitigasi Bencana & Pasang Surut, serta Edukasi Mitigasi). */

import { useEffect, useState } from "react";
import {
  Anchor,
  BookOpenCheck,
  Building2,
  ChevronRight,
  Compass,
  Database,
  ExternalLink,
  Globe,
  GraduationCap,
  Handshake,
  Instagram,
  Layers,
  Map as MapIcon,
  MapPin,
  Phone,
  Plane,
  Radar,
  ShieldAlert,
  Waves,
} from "lucide-react";
import type { MenuKey } from "@/lib/bluetech-data";
import {
  EDUKASI_MITIGASI_LOSARI,
  fetchManifest,
  formatTanggalWaktuId,
  type LosariManifest,
} from "@/lib/losari-data";
import { cn } from "@/lib/utils";

const DAFTAR_MENU: {
  key: MenuKey;
  judul: string;
  desc: string;
  icon: React.ElementType;
}[] = [
  {
    key: "pub-peta",
    judul: "Peta Interaktif",
    desc: "Satu peta terpadu: Batimetri nyata (Mode Peta Laut), Kesesuaian Pelabuhan, bahaya, zona & titik wisata/mitigasi, serta MCDA.",
    icon: MapIcon,
  },
  {
    key: "pub-pelabuhan",
    judul: "Kesesuaian Pelabuhan",
    desc: "Analisis awal kedalaman (LLWS) terhadap kelas kapal berbasis draft + UKC 10%/15%/20% beserta info klik.",
    icon: Anchor,
  },
  {
    key: "pub-pariwisata",
    judul: "Zona Potensial Wisata",
    desc: "Zonasi kelas Tinggi–Rendah, lapisan batimetri, serta 8 destinasi dengan kartu foto hover & klik.",
    icon: Compass,
  },
  {
    key: "pub-mitigasi",
    judul: "Mitigasi Bencana",
    desc: "Peta zona mitigasi, sempadan pantai, batimetri, grafik pasang surut, dan formulir Lapor Masyarakat.",
    icon: ShieldAlert,
  },
  {
    key: "pub-edukasi",
    judul: "Edukasi Mitigasi",
    desc: "Panduan kesiapsiagaan banjir, gelombang & abrasi, cuaca ekstrem, gempa, rob, dan sempadan.",
    icon: GraduationCap,
  },
];

export function PublicBeranda({ onNavigate }: { onNavigate: (key: MenuKey) => void }) {
  const [manifest, setManifest] = useState<LosariManifest | null>(null);
  const [liveRasters, setLiveRasters] = useState<{ id: string; name: string }[] | null>(null);
  const [liveAtraksiCount, setLiveAtraksiCount] = useState<number | null>(null);
  const [liveEdukasi, setLiveEdukasi] = useState<{ id: string; judul: string }[] | null>(null);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      fetchManifest(),
      fetch("/api/datasets?public=1", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch("/api/attractions", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch("/api/education", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ])
      .then(([m, dsResp, attrResp, eduResp]) => {
        if (!mounted) return;
        setManifest(m);
        if (Array.isArray(dsResp?.items)) {
          const rList = dsResp.items
            .filter((d: { dataType: string }) => d.dataType === "Raster")
            .map((d: { slug: string; name: string }) => ({ id: d.slug, name: d.name }));
          setLiveRasters(rList);
        }
        if (Array.isArray(attrResp?.items)) {
          setLiveAtraksiCount(attrResp.items.length);
        }
        if (Array.isArray(eduResp?.items) && eduResp.items.length > 0) {
          setLiveEdukasi(
            eduResp.items.map((e: { id: string; title: string }) => ({ id: e.id, judul: e.title })),
          );
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const rasters = liveRasters ?? manifest?.rasters.map((r) => ({ id: r.id, name: r.name })) ?? [];
  const zonaWisata = manifest?.vectors.ringkasan.zonaWisata ?? [];
  const atraksiCount = liveAtraksiCount ?? manifest?.vectors.ringkasan.atraksiWisata.length ?? 8;
  const edukasiList =
    liveEdukasi ?? EDUKASI_MITIGASI_LOSARI.map((m) => ({ id: m.id, judul: m.judul }));
  const zonaMitigasi = manifest?.vectors.ringkasan.zonaMitigasi ?? [];
  const pasutEkstrem = manifest?.pasangSurut.ringkasan.ekstrem;
  const totalWisataHa = zonaWisata.reduce((s, z) => s + z.luasHa, 0);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-7 md:px-6 md:py-9">
      {/* ===== 1. PALING ATAS: Penjelasan Apa Itu Bluetech + Daftar Ringkasan Menu ===== */}
      <section className="pub-hero relative overflow-hidden rounded-3xl p-6 md:p-8">
        <Waves
          aria-hidden
          className="pointer-events-none absolute -top-10 -right-8 size-52 rotate-12 text-white/8"
          strokeWidth={1.1}
        />

        <div className="relative flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="inline-flex w-fit items-center gap-2 rounded-full bg-white/20 px-3 py-1 text-[11px] font-bold tracking-wide text-white backdrop-blur-sm">
                <MapPin className="size-3.5" />
                KAWASAN PANTAI LOSARI · KOTA MAKASSAR
              </span>

              <button
                type="button"
                onClick={() =>
                  document
                    .getElementById("mitra-indonavtech")
                    ?.scrollIntoView({ behavior: "smooth", block: "start" })
                }
                title="Lihat profil Mitra Proyek Konsultansi Indonavtech"
                className="inline-flex cursor-pointer items-center gap-2.5 rounded-2xl bg-white/12 px-3.5 py-2 ring-1 ring-white/25 backdrop-blur-sm transition-colors hover:bg-white/22"
              >
                <span className="text-[10px] font-bold tracking-wider text-white/85 uppercase">
                  Mitra Proyek Konsultansi
                </span>
                <span className="h-4 w-px bg-white/25" aria-hidden />
                <img
                  src="/images/logo/logo_indonav_putih_trim.png"
                  alt="Logo Indonavtech (INDONAV)"
                  className="h-5 w-auto object-contain"
                />
              </button>
            </div>
            <h1 className="max-w-3xl text-[25px] leading-tight font-bold text-white md:text-[32px]">
              Bluetech — WebGIS Kesesuaian Pelabuhan &amp; Mitigasi Bencana Pesisir
            </h1>
            <p className="max-w-3xl text-[14px] leading-relaxed text-white/88 md:text-[15px]">
              <b className="text-white">Bluetech</b> adalah sistem informasi geografis berbasis web
              yang menyoroti <b className="text-white">analisis kesesuaian perairan pelabuhan</b>{" "}
              (berbasis kedalaman batimetri LLWS &amp; skenario UKC) serta{" "}
              <b className="text-white">mitigasi kebencanaan dan wisata pesisir</b> untuk wilayah
              studi <b className="text-white">Kawasan Pantai Losari, Makassar</b> (119,38–119,42° BT,
              5,12–5,16° LS), dengan cakupan survei batimetri aktual terbatas pada area{" "}
              <b className="text-white">365 × 360 m</b> di depan Anjungan Pantai Losari.
            </p>

            <div className="mt-1 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[12px] text-white/80">
              <span className="inline-flex items-center gap-1.5">
                <Layers className="size-3.5" /> {rasters.length || 7} Output Raster + Batimetri USV/DEM (LLWS)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Database className="size-3.5" /> 3 Layer GeoJSON · 8.909 Titik Sounding · 2 Data Pasang Surut
              </span>
            </div>
          </div>

          {/* Daftar ringkasan seluruh menu langsung di bagian atas */}
          <div className="border-t border-white/20 pt-5">
            <p className="mb-3 text-[11.5px] font-bold uppercase tracking-wider text-white/75">
              Daftar Menu Utama Bluetech
            </p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {DAFTAR_MENU.map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => onNavigate(m.key)}
                    className="group flex flex-col rounded-2xl bg-white/12 p-4 text-left ring-1 ring-white/22 backdrop-blur-sm transition-all hover:-translate-y-0.5 hover:bg-white/20"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex size-9 items-center justify-center rounded-xl bg-white/20 text-white">
                        <Icon className="size-4.5" strokeWidth={2.1} />
                      </span>
                      <ChevronRight className="size-4 text-white/75 transition-transform group-hover:translate-x-0.5" />
                    </div>
                    <span className="mt-3 text-[14px] font-bold text-white">{m.judul}</span>
                    <span className="mt-1 text-[12px] leading-snug text-white/80">{m.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ===== 2. DI BAWAHNYA: Ringkasan Isi dari Seluruh Menu Lainnya ===== */}
      <section className="flex flex-col gap-5">
        <div>
          <h2 className="text-[19px] font-bold tracking-tight text-foreground">
            Ringkasan Informasi Setiap Menu
          </h2>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            Ikhtisar data utama dari Kesesuaian Pelabuhan, Peta Interaktif, Zona Potensial Wisata,
            Mitigasi Bencana, dan Edukasi Mitigasi pada Kawasan Pantai Losari.
          </p>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          {/* Ringkasan Menu Utama Baru: Kesesuaian Pelabuhan */}
          <article className="pub-card flex flex-col rounded-2xl border-primary/35 p-5 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex size-10 items-center justify-center rounded-xl bg-primary/14 text-primary">
                  <Anchor className="size-5" />
                </span>
                <div>
                  <h3 className="text-[15.5px] font-bold text-foreground">
                    Kesesuaian Perairan untuk Pelabuhan
                  </h3>
                  <p className="text-[12px] text-muted-foreground">
                    Analisis awal kedalaman batimetri LLWS terhadap kelas kapal berbasis draft + UKC (10% / 15% / 20%)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("pub-pelabuhan")}
                className="inline-flex items-center gap-0.5 rounded-xl bg-primary px-3 py-1.5 text-[12px] font-semibold text-primary-foreground hover:opacity-92"
              >
                Buka Analisis Pelabuhan <ChevronRight className="size-3.5" />
              </button>
            </div>

            <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
              <div className="pub-row rounded-xl p-3">
                <p className="text-[10.5px] font-semibold text-muted-foreground">Data Utama (PT. Indonav Tech)</p>
                <p className="mt-0.5 font-mono text-[14px] font-bold text-foreground">
                  8.909 titik USV · DEM 0,1 m
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Cakupan survei 365 × 360 m · kedalaman 0,00 – 4,17 m LLWS (uji konsistensi DEM–Excel 1,12 cm)
                </p>
              </div>
              <div className="pub-row rounded-xl p-3">
                <p className="text-[10.5px] font-semibold text-muted-foreground">Skenario UKC (PIANC 121 &amp; PM 129/2016)</p>
                <p className="mt-0.5 font-mono text-[14px] font-bold text-primary">
                  10% · 15% (Standar) · 20%
                </p>
                <p className="text-[11px] text-muted-foreground">Klasifikasi berdasarkan draft kapal, bukan GT</p>
              </div>
              <div className="pub-row rounded-xl p-3">
                <p className="text-[10.5px] font-semibold text-muted-foreground">Info Klik Interaktif</p>
                <p className="mt-0.5 text-[13px] font-bold text-foreground">
                  Kelas Kapal &amp; Jarak Sounding
                </p>
                <p className="text-[11px] text-muted-foreground">Menampilkan kedalaman min. (draft + UKC) &amp; penafian</p>
              </div>
            </div>
          </article>
          {/* Ringkasan Menu 1: Peta Interaktif */}
          <article className="pub-card flex flex-col rounded-2xl p-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex size-10 items-center justify-center rounded-xl bg-ocean-500/12 text-ocean-600 dark:text-ocean-200">
                  <MapIcon className="size-5" />
                </span>
                <div>
                  <h3 className="text-[15.5px] font-bold text-foreground">Peta Interaktif</h3>
                  <p className="text-[12px] text-muted-foreground">
                    {rasters.length || 7} layer raster aktif dalam 1 peta (OSM &amp; Satelit Esri)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("pub-peta")}
                className="inline-flex items-center gap-0.5 text-[12.5px] font-semibold text-primary hover:underline"
              >
                Buka <ChevronRight className="size-3.5" />
              </button>
            </div>

            <div className="mt-4 flex flex-wrap gap-1.5">
              {(rasters.length > 0
                ? rasters
                : [
                    { id: "1", name: "Bahaya Terpadu" },
                    { id: "2", name: "Kelas Potensi Wisata" },
                    { id: "3", name: "Bahaya Banjir" },
                    { id: "4", name: "Gelombang & Abrasi" },
                    { id: "5", name: "Cuaca Ekstrem" },
                    { id: "6", name: "Gempa Bumi" },
                    { id: "7", name: "Fasilitas Umum" },
                  ]
              ).map((r) => (
                <span
                  key={r.id}
                  className="rounded-lg bg-secondary px-2.5 py-1 text-[11.5px] font-medium text-foreground/90"
                >
                  {r.name}
                </span>
              ))}
            </div>

            <p className="mt-4 text-[12.5px] leading-relaxed text-muted-foreground">
              Seluruh layer raster, <b>batimetri nyata (0,0–4,17 m LLWS; kontur 0,5 m &amp; seluruh 8.909
              titik sounding USV)</b>, zona wisata, dan zona mitigasi telah diselaraskan ke{" "}
              <b>WGS 84 (EPSG:4326)</b> serta dilengkapi <b>Mode Peta Laut</b> dan{" "}
              <b>analisis indikator batimetri (MCDA + Monte Carlo)</b>.
            </p>
          </article>

          {/* Ringkasan Menu 2: Zona Potensial Wisata */}
          <article className="pub-card flex flex-col rounded-2xl p-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex size-10 items-center justify-center rounded-xl bg-reef-500/12 text-reef-600 dark:text-reef-200">
                  <Compass className="size-5" />
                </span>
                <div>
                  <h3 className="text-[15.5px] font-bold text-foreground">Zona Potensial Wisata</h3>
                  <p className="text-[12px] text-muted-foreground">
                    3 kelas zonasi (hover tooltip) + {atraksiCount} titik atraksi OSM
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("pub-pariwisata")}
                className="inline-flex items-center gap-0.5 text-[12.5px] font-semibold text-primary hover:underline"
              >
                Buka <ChevronRight className="size-3.5" />
              </button>
            </div>

            <div className="mt-4 flex flex-col gap-2.5">
              {zonaWisata.map((z) => {
                const pct = totalWisataHa > 0 ? Math.round((z.luasHa / totalWisataHa) * 100) : 0;
                return (
                  <div key={z.kelas} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="font-semibold text-foreground">Potensi {z.kelas}</span>
                      <span className="font-mono text-muted-foreground">
                        {z.luasHa.toLocaleString("id-ID")} Ha ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${pct}%`, backgroundColor: z.warna }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <p className="mt-3.5 text-[12px] text-muted-foreground">
              Dilengkapi lapisan batimetri dan foto 8 destinasi: Gedung Mulo, Museum Kota Makassar,
              Patung Tedong Bonga, Tugu Sultan Hasanuddin, Patung Macan, Kanebo Art Shop, Koridor Jl.
              Metro Tanjung Bunga, dan Tugu Ikan Mas.
            </p>
          </article>

          {/* Ringkasan Menu 3: Mitigasi Bencana */}
          <article className="pub-card flex flex-col rounded-2xl p-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex size-10 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
                  <ShieldAlert className="size-5" />
                </span>
                <div>
                  <h3 className="text-[15.5px] font-bold text-foreground">Mitigasi Bencana</h3>
                  <p className="text-[12px] text-muted-foreground">
                    4 zona mitigasi, data pasang surut, &amp; Lapor Masyarakat
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("pub-mitigasi")}
                className="inline-flex items-center gap-0.5 text-[12.5px] font-semibold text-primary hover:underline"
              >
                Buka <ChevronRight className="size-3.5" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              {zonaMitigasi.map((z) => (
                <div key={z.zona} className="pub-row flex items-center justify-between gap-2 rounded-xl px-3 py-2">
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-foreground">
                    <span className="size-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: z.warna }} />
                    {z.zona}
                  </span>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {z.luasHa.toLocaleString("id-ID")} Ha
                  </span>
                </div>
              ))}
            </div>

            {pasutEkstrem ? (
              <div className="mt-3.5 rounded-xl bg-secondary/70 p-3 text-[12px] leading-relaxed text-muted-foreground">
                <b className="text-foreground">Pasang Surut (21 Nov – 20 Des 2026):</b> Pasang
                tertinggi <b className="text-foreground">+{pasutEkstrem.pasangTertinggi.ketinggian.toFixed(2)} m</b> (
                {formatTanggalWaktuId(pasutEkstrem.pasangTertinggi.waktu)}) dan surut terendah{" "}
                <b className="text-foreground">{pasutEkstrem.surutTerendah.ketinggian.toFixed(2)} m</b> MSL.
              </div>
            ) : null}
          </article>

          {/* Ringkasan Menu 4: Edukasi Mitigasi */}
          <article className="pub-card flex flex-col rounded-2xl p-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex size-10 items-center justify-center rounded-xl bg-[#1686C5]/12 text-[#1686C5]">
                  <BookOpenCheck className="size-5" />
                </span>
                <div>
                  <h3 className="text-[15.5px] font-bold text-foreground">Edukasi Mitigasi</h3>
                  <p className="text-[12px] text-muted-foreground">
                    {edukasiList.length} panduan bahaya pesisir &amp; nomor darurat
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("pub-edukasi")}
                className="inline-flex items-center gap-0.5 text-[12.5px] font-semibold text-primary hover:underline"
              >
                Buka <ChevronRight className="size-3.5" />
              </button>
            </div>

            <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {edukasiList.map((m) => (
                <li
                  key={m.id}
                  className={cn(
                    "pub-row flex items-center gap-2 rounded-xl px-3 py-2 text-[12px] font-medium text-foreground/90",
                  )}
                >
                  <span className="size-1.5 shrink-0 rounded-full bg-reef-500" />
                  <span className="truncate">{m.judul}</span>
                </li>
              ))}
            </ul>

            <p className="mt-3.5 text-[12px] leading-relaxed text-muted-foreground">
              Dilengkapi persiapan dasar keluarga (rute evakuasi, tas siaga, pantau BMKG/BPBD) serta
              kontak darurat nasional <b>112</b>, <b>115 (Basarnas)</b>, <b>113</b>, dan <b>119</b>.
            </p>
          </article>
        </div>
      </section>

      {/* ===== 3. CARD KHUSUS MITRA PROYEK KONSULTANSI: INDONAVTECH ===== */}
      <section id="mitra-indonavtech" className="scroll-mt-24 flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-[19px] font-bold tracking-tight text-foreground">
              Mitra Proyek Konsultansi
            </h2>
            <p className="mt-0.5 text-[13px] text-muted-foreground">
              Profil mitra industri pendukung teknologi survei &amp; data batimetri pada proyek
              WebGIS Bluetech.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-ocean-500/12 px-3 py-1 text-[11px] font-semibold text-ocean-700 dark:text-ocean-200">
            <Handshake className="size-3.5" />
            Proyek Konsultansi · Kawasan Pantai Losari
          </span>
        </div>

        <article className="pub-card overflow-hidden rounded-2xl p-5 md:p-6">
          <div className="grid gap-6 lg:grid-cols-[270px_1fr]">
            {/* Kolom kiri: Kotak identitas logo & tautan resmi */}
            <div className="flex flex-col gap-3">
              <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-border/75 bg-secondary/45 px-5 py-6 text-center">
                <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-primary uppercase">
                  Mitra Proyek Konsultansi
                </span>
                <img
                  src="/images/logo/logo_indonav_hitam_trim.png"
                  alt="Logo Indonavtech (INDONAV)"
                  className="h-9 w-auto object-contain dark:hidden"
                />
                <img
                  src="/images/logo/logo_indonav_putih_trim.png"
                  alt="Logo Indonavtech (INDONAV)"
                  className="hidden h-9 w-auto object-contain dark:block"
                />
                <div className="leading-tight">
                  <p className="text-[14px] font-bold text-foreground">Indonavtech</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    Surveying · Pemetaan Udara · Geospasial
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <a
                  href="https://indonavtech.co.id/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9.5 items-center justify-center gap-2 rounded-xl bg-primary px-3.5 text-[12.5px] font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-92"
                >
                  <Globe className="size-4" />
                  Kunjungi Website Resmi
                  <ExternalLink className="size-3.5 opacity-80" />
                </a>
                <a
                  href="https://www.instagram.com/indonav_official/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9.5 items-center justify-center gap-2 rounded-xl border border-border bg-card px-3.5 text-[12.5px] font-semibold text-foreground transition-colors hover:bg-secondary"
                >
                  <Instagram className="size-4 text-[#e1306c]" />
                  @indonav_official
                  <ExternalLink className="size-3.5 text-muted-foreground" />
                </a>
              </div>
            </div>

            {/* Kolom kanan: Deskripsi, 3 sorotan layanan/dukungan data, alamat & kontak */}
            <div className="flex flex-col justify-between gap-4">
              <div>
                <h3 className="text-[17px] font-bold tracking-tight text-foreground">
                  Tentang Indonavtech
                </h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted-foreground">
                  <b className="text-foreground">Indonavtech</b> merupakan mitra proyek konsultansi
                  Bluetech yang bergerak di bidang{" "}
                  <b className="text-foreground">
                    pengadaan perangkat surveying, pemetaan udara, dan pengumpulan data geospasial
                  </b>
                  . Pada pengembangan WebGIS Kawasan Pantai Losari ini, Indonavtech mendukung
                  penyediaan data survei batimetri USV dan model elevasi dasar laut (DEM) beresolusi
                  tinggi.
                </p>
              </div>

              {/* 3 Sorotan Layanan & Kontribusi Data */}
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-border/70 bg-secondary/35 p-3.5">
                  <span className="inline-flex size-8 items-center justify-center rounded-lg bg-ocean-500/12 text-ocean-600 dark:text-ocean-200">
                    <Radar className="size-4" />
                  </span>
                  <p className="mt-2 text-[12.5px] font-bold text-foreground">
                    Perangkat Surveying
                  </p>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
                    Pengadaan instrumen dan perangkat survei presisi untuk akuisisi data lapangan
                    darat maupun perairan.
                  </p>
                </div>

                <div className="rounded-xl border border-border/70 bg-secondary/35 p-3.5">
                  <span className="inline-flex size-8 items-center justify-center rounded-lg bg-reef-500/12 text-reef-600 dark:text-reef-200">
                    <Plane className="size-4" />
                  </span>
                  <p className="mt-2 text-[12.5px] font-bold text-foreground">
                    Pemetaan Udara &amp; Geospasial
                  </p>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
                    Layanan dan solusi pemetaan udara serta pengumpulan data geospasial untuk
                    perencanaan dan analisis wilayah.
                  </p>
                </div>

                <div className="rounded-xl border border-ocean-500/30 bg-ocean-500/[0.06] p-3.5">
                  <span className="inline-flex size-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
                    <Waves className="size-4" />
                  </span>
                  <p className="mt-2 text-[12.5px] font-bold text-foreground">
                    Dukungan Data USV &amp; DEM
                  </p>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
                    <b>8.909 titik</b> survei batimetri USV &amp; DEM <b>0,1 m</b> (datum{" "}
                    <b>LLWS</b>) yang terintegrasi ke seluruh peta &amp; analisis Bluetech.
                  </p>
                </div>
              </div>

              {/* Informasi Alamat & Kontak Resmi */}
              <div className="grid gap-2.5 rounded-xl border border-border/70 bg-secondary/40 p-3.5 text-[12px] sm:grid-cols-[1fr_auto] sm:items-center">
                <div className="flex items-start gap-2 text-muted-foreground">
                  <Building2 className="mt-0.5 size-4 shrink-0 text-primary" />
                  <p className="leading-relaxed">
                    <b className="text-foreground">Alamat:</b> RUKAN GINZA, Cipondoh, Jl. KH. Hasyim
                    Ashari Blok B1-B3, RT.007/RW.002, Neroktog, Kec. Pinang, Kota Tangerang, Banten
                    15146
                  </p>
                </div>
                <a
                  href="tel:+6281278841888"
                  className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 font-mono text-[12px] font-semibold text-foreground transition-colors hover:border-primary/40 hover:text-primary"
                >
                  <Phone className="size-3.5 text-primary" />
                  +62 812-7884-1888
                </a>
              </div>
            </div>
          </div>
        </article>
      </section>
    </div>
  );
}
