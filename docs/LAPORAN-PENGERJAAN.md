# Laporan Pengerjaan — Bluetech WebGIS Kawasan Pantai Losari

Dokumen ini mencatat laporan setiap tahap pengerjaan sesuai protokol (Tahap 1 s.d. Tahap 7).

---

## LAPORAN TAHAP 1 — Audit Proyek, Data, UI, Keamanan & Rencana (Read-Only)

1. **Ringkasan:** Audit menyeluruh dilakukan secara *read-only* terhadap kode, seluruh data di `data/` dan `public/`, antarmuka publik/admin, literatur regulasi (`PM 129/2016`, `PM 40/2021`, `PIANC Report 121 (2014)`), serta pra-cek keamanan dan kesiapan Vercel. Fondasi batimetri nyata (8.909 titik USV & DEM 0,1 m LLWS), Mode Peta Laut, 8 foto destinasi, dan blok mitra PT. Indonav Tech telah terverifikasi ada, sedangkan menu Kesesuaian Pelabuhan, Panel Layer Terpadu (4.3), kartu hover berfoto thumbnail (4.4), registry Sumber Data/ANOMALI (Tahap 5), serta penguatan autentikasi `scrypt` + `AUTH_SECRET` (Tahap 6) belum tersedia.
2. **Checklist:**
   - 1A Audit proyek & kode | Selesai | Struktur Next.js 16, Prisma dual-mode, MCDA & batimetri terverifikasi.
   - 1B–1D Audit data eksisting, batimetri & pasang surut | Selesai | 8.909 titik USV, BigTIFF DEM (RMSE 1,12 cm), 7 raster (2 identik), 3 GeoJSON, 2 CSV pasut terverifikasi.
   - 1E Audit foto destinasi | Selesai | 8/8 cocok di `public/images/destinasi/`; `sharp` sudah terpasang; `thumb/` belum ada.
   - 1F–1G Audit UI & Peta Laut | Selesai | Kesenjangan terhadap Spek 4.1–4.5 terpetakan.
   - 1H–1I Pra-cek keamanan & Vercel | Selesai | Temuan file & baris dicatat tanpa mencetak rahasia.
3. **File:** Dibuat: tidak ada · Diubah: tidak ada · Dihapus: tidak ada (Read-Only).
4. **Keputusan & Asumsi:**
   - `VERIFIED`: Bounding box wilayah studi `119,38160–119,42102° BT`, `5,12349–5,16437° LS`; datum vertikal batimetri **LLWS**; `bahaya_cuaca_ekstrem.tif` === `bahaya_gempa_bumi.tif`; sumber batimetri & pasut dari **PT. Indonav Tech**; penanggung jawab **Kelompok 3 Prokon Mahasiswa**; semua jenis kapal dianalisis sesuai kedalaman aktual `0–4,17 m` LLWS; pengenal fiktif dibersihkan; Prisma/DB dipertahankan untuk alur laporan publik → review admin.
   - `ASSUMPTION`: Makna kolom `EST` di CSV pasut, selisih datum `LLWS` vs `LAT`, arti nilai `bahaya_terpadu.tif` dan `fasilitas_umum.tif`, serta kisaran GT indikatif per kelas *draft*.
5. **Tes:** Tidak dijalankan (Tahap 1 *read-only*).
6. **Masalah, Risiko & Sisa Kerja:** Cakupan survei batimetri terbatas 13,15 Ha dengan kedalaman maks. 4,17 m LLWS; 2 raster identik disembunyikan dari dropdown bahaya sampai terverifikasi; RAM laptop 4 GB.
7. **Konfirmasi Pengguna:** Seluruh 10 pertanyaan & rencana poin (ii), (iii), (iv) telah dijawab dan disetujui oleh pengguna.
8. **Branch & Commit:** Branch `main` (`d720383`), working tree bersih; belum ada commit di Tahap 1.

---

## LAPORAN TAHAP 2 — Batimetri sebagai Indikator Analisis MCDA

1. **Ringkasan:** Memverifikasi dan menyempurnakan indikator Batimetri nyata (`kedalaman` & `kemiringan` dari 8.909 titik USV & DEM 0,1 m, datum LLWS) pada mesin MCDA (`src/lib/analysis-engine.ts`), memperbaiki bug klasifikasi kelas `N` pada `python/mcda_engine.py` (`np.ones` → `np.full(..., 3)`), memperbarui komentar provenance Python, dan menambahkan penjelasan resmi relasi MCDA vs aturan deterministik Kesesuaian Pelabuhan pada panel analisis publik (`losari-analysis-panel.tsx`).
2. **Checklist:**
   - Indikator Batimetri, kelas 6 tingkat & bobot ternormalisasi 100% | Selesai | `LOSARI_DEPTH_CLASSES`, `NORMALIZED_GROUP_WEIGHTS`, `getRenormalizedCritWeights` aktif & terverifikasi.
   - Relasi MCDA vs aturan deterministik Kesesuaian Pelabuhan | Selesai | `MCDA_PORT_SUITABILITY_NOTE` ditambahkan dan tampil di UI analisis.
   - Perbaikan mesin Python Monte Carlo (`python/mcda_engine.py`) | Selesai | Bug kelas default `N` (`1` → `3`) diperbaiki dan komentar "Semua data adalah DEMO" diganti keterangan akurat.
   - Transparansi indikator nyata vs simulasi di UI | Selesai | 2 indikator nyata (`kedalaman`, `kemiringan`) dan 10 indikator simulasi berlabel jelas di `losari-analysis-panel.tsx`.
   - File `docs/LAPORAN-PENGERJAAN.md` | Selesai | Dibuat berisi Laporan Tahap 1 dan Tahap 2.
3. **File:**
   - Dibuat: `docs/LAPORAN-PENGERJAAN.md`
   - Diubah: `python/mcda_engine.py`, `src/lib/analysis-engine.ts`, `src/components/bluetech/losari-analysis-panel.tsx`
   - Dihapus: tidak ada
4. **Keputusan & Asumsi:**
   - `VERIFIED`: Bobot grup MCDA ternormalisasi 100% (Pariwisata: Batimetri 28%; Mitigasi: Batimetri 22%); 389 sel grid 15 m memakai kedalaman & kemiringan nyata datum LLWS; sumber batimetri PT. Indonav Tech.
   - `ASSUMPTION`: 10 kriteria pelengkap non-batimetri pada 389 sel 15 m masih menggunakan pendekatan/simulasi lokal dan ditandai eksplisit sebagai **Simulasi**.
5. **Tes:** ESLint pada `src/lib/analysis-engine.ts` dan `src/components/bluetech/losari-analysis-panel.tsx` (dijalankan sebelum commit); build penuh tidak dijalankan di tahap ini.
6. **Masalah, Risiko & Sisa Kerja:** Proteksi sesi `/api/mcda` & migrasi penuh Monte Carlo TypeScript untuk Vercel dijadwalkan di Tahap 6; lanjut ke Tahap 3 (Kesesuaian Pelabuhan + Panel Layer Terpadu 4.3).
7. **Perlu Konfirmasi Pengguna:** Tidak ada hal baru; berlanjut otomatis ke Tahap 3.
8. **Branch & Commit:** Branch `fitur-batimetri` — commit: `Tahap 2: Selaraskan indikator batimetri MCDA, perbaiki kelas N Python, dan dokumentasikan relasi Kesesuaian Pelabuhan`.

---

## LAPORAN TAHAP 3 — Layer Batimetri Bersama, Data Kesesuaian Pelabuhan & Panel Layer Terpadu (4.3)

1. **Ringkasan:** Membangun satu file konfigurasi deterministik `src/lib/kesesuaian-pelabuhan.ts` (berisi skenario UKC 10%/15%/20% beserta rujukan PM 129/2016 jo. PM 40/2021 & PIANC Report 121 (2014), 5 kelas draft terkalibrasi ke kedalaman aktual Pantai Losari 0–4,17 m LLWS, dan fungsi query klik dengan jarak sounding Excel terdekat), menjalankan skrip `scripts/prepare_port_suitability.mjs` untuk menghasilkan 3 overlay PNG (< 5 KB/file) + grid query klik 3 m (`suitability_grid.json`, 72,6 KB), serta membangun satu komponen Panel Layer Terpadu (`src/components/bluetech/map-layer-panel.tsx`) sesuai spesifikasi 4.3.
2. **Checklist:**
   - Konfigurasi tunggal `src/lib/kesesuaian-pelabuhan.ts` | Selesai | UKC 10/15/20%, 5 bin draft, query klik (darat/kering/luar survei/air + jarak sounding terdekat).
   - Pra-proses data Kesesuaian Pelabuhan (`scripts/prepare_port_suitability.mjs`) | Selesai | `suitability_ukc10/15/20.png` (~4 KB) + `suitability_grid.json` (72,6 KB) + `data/processed/kesesuaian_pelabuhan_losari.json`.
   - Komponen overlay & legenda Kesesuaian Pelabuhan (`bathymetry-layers.tsx`, `losari-map.tsx`) | Selesai | Legenda dinamis membaca config yang sama; atribusi OSM & Sentinel-2 tampil di Mode Peta Laut.
   - Panel Layer Terpadu 4.3 (`src/components/bluetech/map-layer-panel.tsx`) | Selesai | 6 grup lipat (default hanya Kedalaman terbuka), 1 checkbox+dropdown bahaya tanpa duplikat, tombol tema cepat, slider opasitas, peringatan > 2 fill, simpan sesi, lipat di mobile.
3. **File:**
   - Dibuat: `src/lib/kesesuaian-pelabuhan.ts`, `scripts/prepare_port_suitability.mjs`, `public/data/batimetri/suitability_ukc10.png`, `public/data/batimetri/suitability_ukc15.png`, `public/data/batimetri/suitability_ukc20.png`, `public/data/batimetri/suitability_grid.json`, `data/processed/kesesuaian_pelabuhan_losari.json`, `src/components/bluetech/map-layer-panel.tsx`
   - Diubah: `src/components/bluetech/bathymetry-layers.tsx`, `src/components/bluetech/losari-map.tsx`, `docs/LAPORAN-PENGERJAAN.md`
   - Dihapus: tidak ada
4. **Keputusan & Asumsi:**
   - `VERIFIED`: Luas area DEM valid 8,14 Ha; kelas Perairan Cukup Dalam (draft ≥ 3,0 m) berubah dari 0,45 Ha (5,5% pada UKC 10%) → 0,32 Ha (4,0% pada UKC 15%) → 0,20 Ha (2,5% pada UKC 20%); raster Cuaca Ekstrem & Gempa Bumi disembunyikan dari dropdown bahaya publik; raster Fasilitas Umum ditempatkan khusus Admin sampai nilainya terverifikasi.
   - `ASSUMPTION`: Kisaran GT indikatif per bin draft hanya sebagai informasi tambahan (bukan dasar klasifikasi).
5. **Tes:** Skrip `prepare_port_suitability.mjs` berhasil (exit 0); ESLint pada 4 file TS/TSX Tahap 3 dijalankan sebelum commit; build penuh belum dijalankan.
6. **Masalah, Risiko & Sisa Kerja:** Integrasi Panel Layer Terpadu, halaman baru Kesesuaian Pelabuhan, thumbnail & kartu hover destinasi berfoto dikerjakan pada Tahap 4.
7. **Perlu Konfirmasi Pengguna:** Tidak ada hambatan; otomatis lanjut ke Tahap 4.
8. **Branch & Commit:** Branch `fitur-batimetri` — commit: `Tahap 3: Tambah konfigurasi & data Kesesuaian Pelabuhan (UKC 10/15/20%) serta Panel Layer Terpadu 4.3`.

---

## LAPORAN TAHAP 4 — Seluruh Menu Publik, Kesesuaian Pelabuhan & Kartu Destinasi Berfoto (4.1–4.4)

1. **Ringkasan:** Membangun halaman baru **Kesesuaian Perairan untuk Pelabuhan** (`public-pelabuhan.tsx`, dipasang tepat setelah Peta Interaktif) lengkap dengan pemilih UKC 10%/15%/20%, peta batimetri + zona kesesuaian, info klik detail, matriks sensitivitas, dan akordeon ringkas Sumber Data & Metode; mengintegrasikan **1 Panel Layer Terpadu (`MapLayerPanel`)** ke keempat menu peta (`Peta Interaktif`, `Kesesuaian Pelabuhan`, `Zona Potensial Wisata`, `Mitigasi Bencana`); menghasilkan 8 thumbnail 480 px (`public/images/destinasi/thumb/`, total 177,9 KB) lewat `sharp` tanpa mengubah foto asli; membangun registry `src/lib/destinasi.ts` + kartu hover/klik destinasi berfoto (`destination-card.tsx`, delay ~150 ms, skeleton, fallback netral, fokus keyboard & `Esc`); serta memperbarui Beranda & judul aplikasi menyoroti Kesesuaian Pelabuhan & Mitigasi Bencana sambil mempertahankan seluruh blok mitra **Indonavtech** utuh.
2. **Checklist:**
   - Menu & halaman baru **Kesesuaian Pelabuhan** (4.2) | Selesai | UKC 10/15/20%, query klik, jarak sounding, penanganan darat/kering/luar cakupan, penafian, tanpa fitur/kata "jalur"/"alur-pelayaran".
   - **Peta Interaktif** dengan 1 peta + Panel Layer Terpadu 4.3 + toggle Kesesuaian & tautan *"Buka di Kesesuaian Pelabuhan"* | Selesai | Lazy-load layer berat, default 4.3, Mode Peta Laut.
   - **Zona Potensial Wisata** + thumbnail 480 px + kartu hover berfoto (delay 150 ms) & klik pin (4.4) | Selesai | `src/lib/destinasi.ts`, `scripts/prepare_destinasi_thumbs.mjs`, `destination-card.tsx`.
   - **Mitigasi Bencana** dengan Panel Layer Terpadu 4.3 + batimetri | Selesai | Default zona mitigasi + kontur + soundings ON; Lapor Masyarakat & pasut tetap aktif.
   - **Beranda** & judul aplikasi | Selesai | Sorotan Kesesuaian Pelabuhan & Mitigasi Bencana, kartu ringkasan baru, blok Indonavtech tetap utuh.
3. **File:**
   - Dibuat: `scripts/prepare_destinasi_thumbs.mjs`, `public/images/destinasi/thumb/*.jpg` (8 file, 177,9 KB), `src/lib/destinasi.ts`, `src/components/bluetech/destination-card.tsx`, `src/components/bluetech/public-pelabuhan.tsx`
   - Diubah: `src/lib/losari-data.ts`, `src/lib/bluetech-data.ts`, `src/app/layout.tsx`, `src/components/bluetech/losari-map.tsx`, `src/components/bluetech/public-shell.tsx`, `src/components/bluetech/app-shell.tsx`, `src/components/bluetech/public-peta.tsx`, `src/components/bluetech/public-pariwisata.tsx`, `src/components/bluetech/public-mitigasi.tsx`, `src/components/bluetech/public-beranda.tsx`, `docs/LAPORAN-PENGERJAAN.md`
   - Dihapus: tidak ada
4. **Keputusan & Asumsi:**
   - `VERIFIED`: 8 thumbnail 480×300 px berukuran 9,5–28,7 KB (semua ≤ 60 KB, total 177,9 KB); foto asli tidak diubah; kredit foto dikecualikan sesuai keputusan pengguna; tidak ada fitur rute/jalur.
   - `ASSUMPTION`: 2 titik OSM tanpa nama (`atr-3`, `atr-5`) ditandai `verified: false` di `src/lib/destinasi.ts` dengan catatan hasil verifikasi manual pemilik proyek.
5. **Tes:** `prepare_destinasi_thumbs.mjs` berhasil (exit 0); ESLint pada seluruh file Tahap 4 dijalankan sebelum commit.
6. **Masalah, Risiko & Sisa Kerja:** Tautan *"Sumber Data, Metode & Lisensi"* di footer dan akordeon Pelabuhan saat ini mengarah ke `pub-sumber-data` yang langsung dibangun di Tahap 5.
7. **Perlu Konfirmasi Pengguna:** Tidak ada hambatan; otomatis lanjut ke Tahap 5.
8. **Branch & Commit:** Branch `fitur-batimetri` — commit: `Tahap 4: Bangun menu Kesesuaian Pelabuhan, Panel Layer di 4 menu, thumbnail & kartu hover destinasi`.

---

## LAPORAN TAHAP 5 — Transparansi Sumber Data, Anomali & Atribusi

1. **Ringkasan:** Membuat registry tunggal provenance `src/lib/sumber-data.ts` (16 item dataset & indikator berlabel `asli` / `olahan` / `simulasi`), catatan anomali terstruktur `data/ANOMALI.md` (7 kode `ANM-01` s.d. `ANM-07`), serta halaman publik **Sumber Data & Metode** (`public-sumber-data.tsx`) yang terhubung dari Footer dan akordeon di *Kesesuaian Pelabuhan*. Pengenal fiktif (`admin@bluetech.id`, `admin@bluetech-losari.id`, dan 3 laporan contoh fiktif `Daeng Sila` / `Ibu Rahma` / `Andi Baso`) sudah dibersihkan, label umum "DEMO" diganti status akurat per layer, dan atribusi `© OpenStreetMap contributors`, Esri, Copernicus Sentinel-2, PT. Indonav Tech, serta daftar pustaka open-source dari `package.json` telah ditampilkan.
2. **Checklist:**
   - Registry tunggal `src/lib/sumber-data.ts` + badge status di panel layer, legenda, popup | Selesai | 16 entri dengan status `asli` / `olahan` / `simulasi`.
   - Pelacak anomali `data/ANOMALI.md` (7 poin) | Selesai | Raster identik & `fasilitas_umum` disembunyikan/dipisah sampai terverifikasi.
   - Halaman publik **Sumber Data & Metode** + versi lipat di Pelabuhan | Selesai | Dibangkitkan langsung dari `sumber-data.ts` & `kesesuaian-pelabuhan.ts`; penanggung jawab **Kelompok 3 Prokon Mahasiswa**.
   - Atribusi & Lisensi (OSM, Sentinel-2, PT. Indonav Tech, open-source) | Selesai | Atribusi OSM tampil termasuk pada Mode Peta Laut; blok Indonavtech tetap utuh.
   - Pembersihan pengenal fiktif & pernyataan umum "DEMO" | Selesai | Email palsu & 3 seed laporan contoh fiktif dibersihkan; laporan nyata dari publik tetap masuk ke Admin.
3. **File:**
   - Dibuat: `src/lib/sumber-data.ts`, `data/ANOMALI.md`, `src/components/bluetech/public-sumber-data.tsx`
   - Diubah: `src/components/bluetech/app-shell.tsx`, `src/components/bluetech/sidebar.tsx`, `src/components/bluetech/pengaturan-view.tsx`, `src/lib/db-seed.ts`, `src/components/bluetech/welcome-banner.tsx`, `src/components/bluetech/summary-panel.tsx`, `docs/LAPORAN-PENGERJAAN.md`
   - Dihapus: tidak ada
4. **Keputusan & Asumsi:**
   - `VERIFIED`: Sumber batimetri & pasang surut = **PT. Indonav Tech**; penanggung jawab = **Kelompok 3 Proyek Konsultansi (Mahasiswa)**; tile OSM publik masih dipakai dengan atribusi wajib `© OpenStreetMap contributors` (alternatif seperti CARTO/MapTiler dicatat bila trafik produksi tinggi); izin logo Indonavtech dikonfirmasi.
   - `ASSUMPTION`: Referensi `PM 129/2016 jo. PM 40/2021` diberi catatan "verifikasi pasal dan angka terhadap naskah resmi"; kisaran GT kapal per draft diberi catatan TODO sumber lokal.
5. **Tes:** ESLint pada seluruh file Tahap 5 dijalankan sebelum commit; pengujian runtime penuh & `tsc` dijadwalkan setelah Tahap 6 pada Tahap 7.
6. **Masalah, Risiko & Sisa Kerja:** **BERHENTI sebelum Tahap 6 (Keamanan & Kesiapan Vercel)** sesuai protokol. Tahap 6 akan bekerja pada branch baru `perbaikan-akhir` (dibuat dari `fitur-batimetri`).
7. **Yang Harus Disiapkan Pengguna sebelum Tahap 6:**
   - Siapkan **kata sandi Admin BARU** (jangan pernah ditulis di chat, kode, atau file dokumentasi — nanti akan di-hash secara lokal memakai skrip interaktif `scripts/buat-hash-sandi.mjs`).
   - Akses ke **Vercel Project Settings → Environment Variables** untuk memasang `AUTH_SECRET`, `ADMIN_USERNAME`, dan `ADMIN_PASSWORD_HASH` (beserta `DATABASE_URL` Neon yang sudah ada).
   - Konfirmasi apakah kamu mau tetap memakai tile jalan OSM standar (cukup untuk presentasi/kuliah dengan atribusi wajib) atau ingin beralih ke penyedia tile lain (mis. CARTO Positron).
8. **Branch & Commit:** Branch `fitur-batimetri` — commit: `Tahap 5: Tambah registry Sumber Data, ANOMALI.md, halaman Sumber Data & Metode, atribusi, dan bersihkan data fiktif`.
