# AGENTS.md — Panduan untuk agen AI (Bluetech)

## Gambaran proyek
- **Bluetech**: WebGIS Perencanaan Ruang Laut & Mitigasi Bencana. Ini tugas akhir mata kuliah Proyek Konsultansi.
- Teknologi: Next.js 16, React 19, Tailwind v4, shadcn/ui, Prisma (PostgreSQL Neon di produksi/preview Vercel atau SQLite lokal `db/custom.db`), peta Leaflet/OpenStreetMap.
- Analisis MCDA & Monte Carlo (Analisis Sensitivitas): menggunakan `src/lib/analysis-engine.ts` + `python/mcda_engine.py` lewat `/api/mcda`, dengan **fallback TypeScript identik** bila `python3` tidak tersedia pada host Windows/Vercel. Bobot grup ternormalisasi tepat 100%.
- Antarmuka publik dan Peta Laut sudah terhubung ke **data nyata Kawasan Pantai Losari** di `public/data/` (7 raster bahaya/potensi/fasilitas, 3 GeoJSON zona/atraksi, 2 data pasang surut, batimetri survei USV & DEM aktual, serta 8 foto destinasi wisata). Bagian indikator MCDA non-batimetri yang belum punya lapisan spasial lokal (mis. arus, ekosistem, aksesibilitas) masih memakai nilai simulasi terlabeli jelas (`dataProvenance`).
- Wilayah studi (turunan gabungan 3 GeoJSON + buffer `0,005°` ≈ 550 m): **Kawasan Pantai Losari, Makassar — `119,38160–119,42102° BT` dan `5,12349–5,16437° LS`** (~4,37 km × 4,52 km).

## Struktur folder data
```
data/
├── raw/                  DATA MENTAH — hanya baca, jangan diubah atau ditimpa
│   ├── batimetri/        Excel survei USV (`Pengolahan_Batimetri_USV_RTK_Palem.xlsx`) & BigTIFF DEM (`DEM_Apache_Makassar.tif`)
│   ├── citra_satelit/    Sentinel-2 L2A, 14 Nov 2026 (B02, B03, B04, B08, True color)
│   └── osm_sulawesi/     Shapefile OpenStreetMap (Geofabrik) seluruh Sulawesi, per 20 Nov 2026
├── processed/            Hasil olahan
│   ├── raster/           GeoTIFF bahaya & fasilitas (7 file)
│   ├── vector/           GeoJSON zona & atraksi (3 file)
│   └── batimetri_losari_ringkasan.json   Ringkasan seluruh 8.909 titik USV & 389 sel indikator 15 m
├── parameter/            Data parameter (CSV pasang surut)
└── DATA-CATALOG.md       Daftar rinci setiap file — BACA INI SEBELUM MENYENTUH DATA

public/
├── data/                 Aset ringan siap-web (< 2 MB, EPSG:4326) hasil `scripts/`
│   ├── batimetri/        `bathy_shading.png`, `bathy_contours.geojson`, `soundings_lod.json`, `losari_land.png`, `bathy_summary.json`
│   ├── raster/           7 overlay PNG
│   ├── vector/           3 GeoJSON bersih
│   └── parameter/        2 JSON pasang surut
└── images/destinasi/     8 foto destinasi wisata (JPEG, snake_case, < 400 KB)
```

## Aturan wajib untuk data
1. `data/raw/` **hanya boleh dibaca**. Jangan edit, timpa, atau hapus.
2. Hasil olahan baru disimpan dengan **nama baru** di `data/processed/`. Jangan menimpa file yang ada.
3. Nama file baru: huruf kecil, tanpa spasi, memakai garis bawah (`snake_case`).
4. Jangan membaca seluruh file besar sekaligus. Layer `gis_osm_buildings_a_free_1` berukuran sekitar 1,2 GB dan harus difilter dengan batas wilayah (bounding box) dulu.
5. Jangan menaruh TIFF besar (sekitar 55 MB) atau data mentah di `public/`. Browser tidak bisa menampilkannya langsung. Konversi dulu ke PNG overlay, tile, atau GeoJSON yang sudah disederhanakan, lalu taruh hasil ringannya di `public/data/`.
6. Jangan commit `data/raw/` dan `data/processed/raster/` ke Git (sudah ada di `.gitignore`).

## Sistem koordinat (CRS) & Datum Batimetri
- Vektor (GeoJSON, OSM) dan raster besar: **EPSG:4326** (WGS 84).
- Raster `bahaya_terpadu.tif`, `potensi_wisata_kelass.tif`, serta seluruh data batimetri USV & BigTIFF `DEM_Apache_Makassar.tif` (meski tag EPSG di header TIFF kosong): **EPSG:32750** (WGS 84 / UTM zona 50S).
- Datum vertikal resmi batimetri: **LLWS** (*Lowest Low Water Spring*). **Seluruh 8.909 titik USV** (7.113 `QC = OK` + 1.796 `QC = CHECK`, `Bottom Elevation - Tide (m)` dikonversi menjadi kedalaman positif m di bawah LLWS) dirender di semua menu peta dengan status QC terlihat di popup detail.
- Web (Leaflet) memakai EPSG:4326. Reproyeksi dulu bila perlu (`scripts/prepare_public_data.mjs` dan `scripts/prepare_bathymetry.mjs`) dan catat di `DATA-CATALOG.md`.
- Nilai NoData berbeda-beda per raster (`-999`, `-9999`, `-3.4e38`). Lihat `DATA-CATALOG.md`.

## Spesifikasi UI Publik & Konvensi Peta Laut
1. **Beranda (`public-beranda.tsx`)**: penjelasan ringkas Bluetech & daftar menu di bagian paling atas, diikuti ringkasan seluruh menu (termasuk indikator batimetri).
2. **Peta Interaktif (`public-peta.tsx`)**: menggabungkan semua layer dalam satu peta (7 raster, Batimetri, Zona & Titik Wisata, Zona & Titik Mitigasi), mendukung 3 basemap termasuk **Mode Peta Laut**, serta menampilkan panel hasil analisis MCDA + Monte Carlo (`losari-analysis-panel.tsx`).
3. **Zona Potensial Wisata (`public-pariwisata.tsx`)**: peta dengan layer batimetri + legenda terpadu (batimetri langsung di bawah legenda zona), 8 foto destinasi tanpa kredit foto, popup klik berisi judul + foto + informasi singkat, dan tooltip hover tetap aktif.
4. **Mitigasi Bencana (`public-mitigasi.tsx`)**: peta zona mitigasi + layer batimetri dengan legenda terpadu, data pasang surut, dan formulir **Lapor Masyarakat** di dalam menu ini.
5. **Edukasi Mitigasi (`public-edukasi.tsx`)**: panduan kesiapsiagaan sesuai bahaya di data olahan (banjir, gelombang ekstrem & abrasi, cuaca ekstrem, gempa bumi).
6. **Tombol Admin**: di sisi kanan navigasi; membuka dialog login pop-up sebelum masuk ke halaman Admin (`dashboard-view.tsx` juga menampilkan kartu **Peta Laut Pantai Losari – Kedalaman Perairan** nyata).
7. **Konvensi Peta Laut (`bathymetry-layers.tsx` & `nautical-chart.tsx`)**: 6 kelas kedalaman LLWS (`<0`, `0–1`, `1–2`, `2–3`, `3–4`, `>4 m`), kontur interval `0,5 m` dengan kontur indeks `1,0 m` lebih tebal, soundings multi-LOD *shoal-biased* dirender pada satu layer `<canvas>` (klik untuk detail koordinat desimal + DMS), daratan dari Sentinel-2 NDWI, dan hanya menggunakan nama tempat terverifikasi dari OSM/data.

## Hal yang belum pasti — tanya pengguna, jangan menebak
- Arti nilai di raster bahaya (skala 0–1, kelas 0–3, dan lainnya) dan metode pembuatannya.
- Makna kolom `EST` di CSV pasang surut, dan apakah nama kedua file CSV sesuai isinya.
- Dua raster (`bahaya_cuaca_ekstrem.tif` dan `bahaya_gempa_bumi.tif`) **identik byte per byte**. Tanyakan apakah itu disengaja.

## Menjalankan proyek (Windows)
```
copy .env.example .env
npm install
npm run dev          # http://localhost:3000
```
Kredensial Admin: diatur lewat `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH` (buat dengan `node scripts/buat-hash-sandi.mjs`), dan `AUTH_SECRET` di file `.env` lokal atau Vercel Environment Variables (jangan pernah ditulis langsung di repo).

## Cara bekerja
- Jawab dan beri penjelasan dalam **bahasa Indonesia**. Pengguna masih belajar, jadi jelaskan langkah dengan sederhana.
- Jelaskan rencana sebelum mengubah banyak file. Ubah sedikit-sedikit dan mudah dicek.
- Jangan jalankan `npm audit fix --force`, dan jangan menghapus `db/custom.db` tanpa bertanya.
- Skrip pengolahan data ditaruh di `scripts/` dan ditulis supaya bisa dijalankan ulang.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
