# AGENTS.md — Panduan untuk agen AI (Bluetech)

## Gambaran proyek
- **Bluetech**: WebGIS Analisis Kesesuaian Pelabuhan (berbasis kedalaman perairan), Mitigasi Bencana Pesisir, dan Zona Potensial Wisata untuk **Kawasan Pantai Losari, Kota Makassar**. Tugas akhir mata kuliah Proyek Konsultansi (**Kelompok 3 Prokon Mahasiswa**) bersama mitra **PT. Indonav Tech** (*Mitra Proyek Konsultansi*).
- Teknologi: Next.js 16, React 19, Tailwind v4, shadcn/ui, Prisma (PostgreSQL Neon di produksi/preview Vercel atau SQLite lokal `db/custom.db`), peta Leaflet/OpenStreetMap.
- Analisis MCDA & Sensitivitas Monte Carlo: menggunakan `src/lib/analysis-engine.ts` dan mesin TypeScript murni `src/lib/mcda-ts.ts` melalui `POST /api/mcda` (wajib sesi Admin, kompatibel penuh di serverless Vercel tanpa `python3`). File `python/mcda_engine.py` tetap disimpan untuk validasi lokal opsional. Bobot kelompok indikator ternormalisasi tepat 100%.
- Transparansi Data: seluruh dataset & statusnya (`asli` / `olahan` / `simulasi`) dicatat pada satu registry tunggal `src/lib/sumber-data.ts`, serta seluruh anomali terbuka dilacak di `data/ANOMALI.md`.
- Wilayah studi (turunan gabungan 3 GeoJSON + buffer `0,005°` ≈ 550 m): **Kawasan Pantai Losari, Makassar — `119,38160–119,42102° BT` dan `5,12349–5,16437° LS`** (~4,37 km × 4,52 km). Cakupan survei batimetri USV/DEM aktual: **`119,40168–119,40496° BT`, `5,13848–5,14174° LS`** (`365,4 × 360,0 m`, ~13,15 Ha).

## Struktur folder data
```
data/
├── raw/                  DATA MENTAH — hanya baca, jangan diubah atau ditimpa
│   ├── batimetri/        Excel survei USV (`Pengolahan_Batimetri_USV_RTK_Palem.xlsx`) & BigTIFF DEM (`DEM_Apache_Makassar.tif`) — PT. Indonav Tech
│   ├── citra_satelit/    Sentinel-2 L2A, 14 Nov 2026 (B02, B03, B04, B08, True color)
│   └── osm_sulawesi/     Shapefile OpenStreetMap (Geofabrik) seluruh Sulawesi, per 20 Nov 2026
├── processed/            Hasil olahan
│   ├── raster/           GeoTIFF bahaya & fasilitas (7 file)
│   ├── vector/           GeoJSON zona & atraksi (3 file)
│   └── batimetri_losari_ringkasan.json   Ringkasan seluruh 8.909 titik USV & 389 sel indikator 15 m
├── parameter/            Data parameter (2 CSV pasang surut — PT. Indonav Tech)
├── ANOMALI.md            Pelacakan anomali & kualitas data terbuka/selesai
└── DATA-CATALOG.md       Daftar rinci setiap file — BACA INI SEBELUM MENYENTUH DATA

public/
├── data/                 Aset ringan siap-web (< 400 KB/berkas, EPSG:4326) hasil `scripts/`
│   ├── batimetri/        `bathy_shading.png`, `bathy_contours.geojson`, `soundings_lod.json`, `losari_land.png`, `bathy_summary.json`, `suitability_grid.json`, `suitability_ukc10/15/20.png`
│   ├── raster/           7 overlay PNG
│   ├── vector/           3 GeoJSON bersih
│   └── parameter/        2 JSON pasang surut
└── images/destinasi/     8 foto destinasi wisata asli (JPEG) + subfolder `thumb/` (8 thumbnail 480 px)
```

## Aturan wajib untuk data
1. `data/raw/` **hanya boleh dibaca**. Jangan edit, timpa, atau hapus.
2. Hasil olahan baru disimpan dengan **nama baru** di `data/processed/`. Jangan menimpa file yang ada.
3. Nama file baru: huruf kecil, tanpa spasi, memakai garis bawah (`snake_case`).
4. Jangan membaca seluruh file besar sekaligus (`gis_osm_buildings_a_free_1` ~1,2 GB, raster ~55 MB, BigTIFF DEM ~21,9 MB).
5. Jangan menaruh TIFF besar atau data mentah di `public/`. Konversi dulu ke aset ringan (< 2 MB) dengan skrip di `scripts/`.
6. Jangan commit `data/raw/`, `data/processed/raster/`, dan `.env` ke Git (sudah ada di `.gitignore`).

## Sistem koordinat (CRS) & Datum Batimetri
- Vektor (GeoJSON, OSM) dan raster besar: **EPSG:4326** (WGS 84).
- Raster `bahaya_terpadu.tif`, `potensi_wisata_kelass.tif`, serta seluruh data batimetri USV & BigTIFF `DEM_Apache_Makassar.tif` (meski tag EPSG di header TIFF kosong): **EPSG:32750** (WGS 84 / UTM zona 50S).
- Datum vertikal resmi batimetri: **LLWS** (*Lowest Low Water Spring*). **Seluruh 8.909 titik USV** (7.113 `QC = OK` + 1.796 `QC = CHECK`) dirender pada satu `<canvas>` multi-LOD di seluruh menu peta dengan status QC terlihat pada popup klik.
- Web (Leaflet) memakai EPSG:4326 dengan basemap default **OpenStreetMap standar** (`© OpenStreetMap contributors`).

## Spesifikasi UI Publik, Konvensi Peta Laut, Pelabuhan & Panel Layer
1. **Beranda (`public-beranda.tsx`)**: ringkasan Bluetech & daftar menu di paling atas, sorotan **Kesesuaian Pelabuhan & Mitigasi Bencana Pesisir**, blok mitra **Indonavtech** (*Mitra Proyek Konsultansi*) di Hero/Kartu/Footer, serta ringkasan seluruh menu.
2. **Peta Interaktif (`public-peta.tsx`)**: SATU peta terpadu memakai `MapLayerPanel`, mendukung Mode **Peta Laut**, overlay batimetri, toggle Kesesuaian Pelabuhan (UKC 10/15/20% sinkron dengan tombol *"Buka di Kesesuaian Pelabuhan"*), bahaya, zona & titik wisata/mitigasi, serta panel analisis indikator batimetri (`losari-analysis-panel.tsx`).
3. **Kesesuaian Pelabuhan (`public-pelabuhan.tsx`)**: judul *"Kesesuaian Perairan untuk Pelabuhan"*, subjudul *"Analisis awal kedalaman perairan terhadap kelas kapal"*. Aturan deterministik: `Kedalaman (LLWS) >= Draft maks. × (1 + Gross UKC)` dengan 3 skenario UKC (`10%`, `15%` default, `20%`) terpusat di **`src/lib/kesesuaian-pelabuhan.ts`**. Nilai GT wajib diberi label **`indikatif, belum bersumber`** (bukan dasar klasifikasi). Dilarang membuat fitur rute atau memakai kata `"jalur"`/`"alur-pelayaran"` di antarmuka (kecuali kutipan penafian wajib).
4. **Zona Potensial Wisata (`public-pariwisata.tsx`)**: peta dengan layer batimetri bersama, data terpusat di `src/lib/destinasi.ts`, kartu hover berthumbnail (jeda 150 ms, aksesibel keyboard & `Esc`) dan kartu klik terpaku dengan foto penuh (`destination-card.tsx`), tanpa teks kredit foto sesuai arahan pemilik.
5. **Mitigasi Bencana (`public-mitigasi.tsx`)**: peta zona mitigasi + layer batimetri bersama, grafik & jadwal pasang surut (disajikan sesuai isi sebenarnya), dan formulir **Lapor Masyarakat** (`public-lapor.tsx`) yang mengirim laporan ke database Admin tanpa mengekspos identitas pelapor ke publik.
6. **Edukasi Mitigasi (`public-edukasi.tsx`)**: panduan kesiapsiagaan bahaya pesisir sesuai data olahan.
7. **Sumber Data & Metode (`public-sumber-data.tsx`)**: halaman publik (tautan di Footer + ringkasan lipat di Kesesuaian Pelabuhan) yang dibangkitkan langsung dari `src/lib/sumber-data.ts` (status data, metode, rujukan PIANC 121 / PM 129/2016 jo. PM 40/2021, penafian, lisensi open-source).
8. **Panel Layer Bersama (`map-layer-panel.tsx`)**: dipakai bersama oleh 4 menu peta, grup lipat (*Kedalaman* terbuka default, *Kesesuaian Pelabuhan*, *Bahaya* 1 checkbox + 1 dropdown tanpa pasangan raster duplikat `ANM-01`, *Wisata*, *Mitigasi*, *Lanjutan* terlipat; `fasilitas_umum` khusus Admin), preset tema cepat, slider opacity tiap fill, urutan tumpukan tetap, peringatan >2 layer fill, tombol *"Atur ulang tampilan"*, dan simpan pilihan per menu selama sesi.
9. **Konvensi Peta Laut (`bathymetry-layers.tsx` & `nautical-chart.tsx`)**: 6 kelas kedalaman LLWS, kontur interval `0,5 m` (indeks `1,0 m` tebal), soundings single-canvas multi-LOD (klik untuk detail koordinat desimal + DMS + datum LLWS + status QC), daratan Sentinel-2 NDWI, graticule, mawar kompas, blok judul, skala bar, penafian *"Bukan untuk navigasi"*, kredit PT. Indonav Tech & `© OpenStreetMap contributors`.

## Keamanan & Autentikasi (JANGAN TULIS KREDENSIAL DI REPO)
- Autentikasi Admin berjalan penuh di server (`/api/auth/login`, `/api/auth/logout`, `/api/auth/session`) memakai hash `scrypt` (`crypto.timingSafeEqual`) dan cookie `HttpOnly` bertanda tangan HMAC-SHA256 berwaktu kedaluwarsa.
- Variabel lingkungan wajib (nilai hanya di `.env` lokal yang diabaikan Git dan Vercel Environment Variables, **jangan pernah ditulis di kode, dokumen, komentar, atau chat**):
  - `DATABASE_URL`
  - `ADMIN_USERNAME`
  - `ADMIN_PASSWORD_HASH` (buat lokal dengan `node scripts/buat-hash-sandi.mjs`)
  - `AUTH_SECRET` (buat lokal dengan `node scripts/buat-hash-sandi.mjs`)
- Seluruh endpoint yang membaca laporan warga/data pribadi atau mengubah data Admin wajib memanggil `requireAdmin(req)` (`401`). `POST /api/reports` tetap terbuka untuk warga dengan validasi `zod`, batas ukuran 16 KB, honeypot `website`, rate limit dasar, dan tanpa ekspos error DB maupun data pribadi publik.

## Hal yang belum pasti (`data/ANOMALI.md`) — tanya pengguna, jangan menebak
- `ANM-01`: File asli mana yang benar antara `bahaya_cuaca_ekstrem.tif` dan `bahaya_gempa_bumi.tif` (keduanya identik).
- `ANM-02`: Konfirmasi penamaan tertukar kedua file CSV pasang surut.
- `ANM-03`: Makna kolom `EST` dan selisih elevasi pasti antara datum `LLWS` dan `LAT`.
- `ANM-04`: Metode/satuan pasti `bahaya_terpadu.tif`, `fasilitas_umum.tif`, dan raster bahaya skala `0–1`.

## Menjalankan proyek (Windows)
```powershell
copy .env.example .env
node scripts/buat-hash-sandi.mjs
npm install
$env:NODE_OPTIONS="--max-old-space-size=4096"
npm run dev          # http://localhost:3000
```

## Cara bekerja
- Jawab dan beri penjelasan dalam **bahasa Indonesia** yang sederhana dan jelas.
- Jangan jalankan `npm audit fix --force`, `git reset --hard`, `git clean`, atau `git push` tanpa izin pengguna.
- Gunakan `NODE_OPTIONS=--max-old-space-size=4096` untuk perintah Node berat, dan jangan jalankan server dev kedua bila port 3000 sedang terpakai.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
