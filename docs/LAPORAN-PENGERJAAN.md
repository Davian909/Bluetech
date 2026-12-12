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
