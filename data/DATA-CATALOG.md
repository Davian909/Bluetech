# DATA-CATALOG — Bluetech

Daftar data proyek. Informasi bertanda **[terverifikasi]** dibaca langsung dari file (header TIFF, isi CSV/GeoJSON, daftar arsip). Bertanda **[dugaan]** berarti belum pasti dan perlu dikonfirmasi pemilik data.

Terakhir diperiksa: 13 Desember 2026. Total data mentah & olahan lokal sekitar 1,8 GB; seluruh aset siap-web di `public/data/` dan `public/images/` berjumlah 44 berkas (total 3,25 MB, terbesar 560,9 KB). Penyedia data batimetri & pasang surut terkonfirmasi: **PT. Indonav Tech**. Catatan anomali terbuka dilacak di `data/ANOMALI.md`.

## Pemetaan nama folder dan file

| Nama asli | Nama baru (yang dipakai di dokumen ini) |
|---|---|
| `Data/Raw/Citra Satelit` | `data/raw/citra_satelit` |
| `Data/Raw/Data Jalanan Sulawesi` | `data/raw/osm_sulawesi` |
| `Data/Processed/Raster` | `data/processed/raster` |
| `Data/Processed/Vector` | `data/processed/vector` |
| `Data/Parameter` | `data/parameter` |

Folder `osm_sulawesi` dipakai karena isinya bukan hanya jalan, tapi seluruh layer OpenStreetMap Sulawesi.
Nama file olahan dan parameter sudah dirapikan (tanpa spasi dan tanda kurung). Nama aslinya tetap tercatat di kolom "Nama asli".

---

## 1. Data olahan — raster (`data/processed/raster/`)

Semua berformat GeoTIFF, tanpa kompresi, 1 band.

### 1a. Raster besar (EPSG:4326, WGS 84) — [terverifikasi]

Semua mencakup area yang sama: **119,0–120,0 BT dan 6,0–5,0 LS** (sekitar 1° × 1°). Resolusi sekitar 30 m. Ukuran tiap file sekitar 55 MB.

| Nama baru | Nama asli | Piksel | Tipe | NoData | Rentang nilai valid | Dugaan isi |
|---|---|---|---|---|---|---|
| `bahaya_cuaca_ekstrem.tif` | `Cuaca Ekstrem.tif` | 3709 × 3709 | float32 | -999 | sekitar 0,16 – 0,35 | indeks bahaya cuaca ekstrem [dugaan] |
| `bahaya_gelombang_abrasi.tif` | `Peta Bahaya Bencana (Gelombang Ekstrim dan Abrasi.tif` | 3709 × 3709 | float32 | -9999 | sekitar 0,44 – 0,63 | indeks bahaya gelombang ekstrem dan abrasi [dugaan] |
| `bahaya_banjir.tif` | `Peta Bencana Bahaya (Banjir).tif` | 3721 × 3721 | float32 | -9999 | 0 – 1 | indeks bahaya banjir (ternormalisasi) [dugaan] |
| `fasilitas_umum.tif` | `Raster Fasilitas Umum.tif` | 3709 × 3709 | float32 | -3,4e38 | nilai diskrit: 0, 500, 2000, 3000, 3200, 6000, 10000 | belum diketahui; mungkin kelas jarak (meter) [dugaan] |
| `bahaya_gempa_bumi.tif` | `Raster Gempa Bumi.tif` | 3709 × 3709 | float32 | -999 | sama dengan cuaca ekstrem | **identik dengan `bahaya_cuaca_ekstrem.tif`** |

> **Perlu dicek:** `bahaya_cuaca_ekstrem.tif` (asli: `Cuaca Ekstrem.tif`) dan `bahaya_gempa_bumi.tif` (asli: `Raster Gempa Bumi.tif`) mempunyai hash MD5 yang sama (`98da16c8...`), artinya isinya persis sama. Kemungkinan salah ekspor. Jangan dipakai untuk analisis sebelum dikonfirmasi.
>
> Nama asli file gelombang punya tanda kurung yang tidak berpasangan, itu sebabnya namanya sudah diganti.

### 1b. Raster kecil (EPSG:32750, WGS 84 / UTM zona 50S) — [terverifikasi]

Mencakup area kecil sekitar 4 km × 3,5 km, tipe uint8.

| Nama | Piksel (L × T) | Resolusi | Nilai | Dugaan isi |
|---|---|---|---|---|
| `bahaya_terpadu.tif` | 132 × 116 | sekitar 30 m | 0 (9.770 piksel), 1 (413), 2 (1.688), 3 (3.441) | kelas bahaya terpadu: 1 rendah, 2 sedang, 3 tinggi; 0 di luar area [dugaan] |
| `potensi_wisata_kelass.tif` | 387 × 344 | 10 m | 0 (57.695), 1 (10.406), 2 (33.188), 3 (31.839) | kelas potensi wisata: 1 rendah, 2 sedang, 3 tinggi; 0 di luar area [dugaan] |

Dugaan kelas 1–3 didukung oleh file GeoJSON di bawah (gridcode 1 = Rendah, 2 = Sedang, 3 = Tinggi). Nama file `potensi_wisata_kelass` mengandung salah ketik ("kelass"). Boleh diganti, tapi ubah juga rujukan di kode.

> Raster besar (EPSG:4326) dan kecil (EPSG:32750) memakai CRS berbeda. Samakan CRS sebelum dioverlay atau dihitung bersama.

---

## 2. Data olahan — vektor (`data/processed/vector/`) — [terverifikasi]

Semua GeoJSON, EPSG:4326.

| File | Geometri | Jumlah fitur | Atribut penting | Isi |
|---|---|---|---|---|
| `zona_mitigasi.geojson` | Polygon / MultiPolygon | 4 | `gridcode`, `zona_mitigasi_bencana`, `Shape_Length`, `Shape_Area` | Bahaya Rendah (1), Sedang (2), Tinggi (3), dan Sempadan Pantai (tanpa gridcode). Area 119,39–119,41 BT, 5,155–5,133 LS |
| `zona_wisata_FeaturesToJSON.geojson` | Polygon / MultiPolygon | 3 | `gridcode`, `kelas`, `osm_type`, `Shape_Area` | Zona wisata kelas Rendah (1), Sedang (2), Tinggi (3) |
| `atraksi_wisata.geojson` | Point | 8 | `tourism`, `name`, `osm_id`, `addr_*` | Titik atraksi dari OSM: Gedung Mulo, Museum Kota Makassar, Tugu Sultan Hasanuddin, Patung Tedong Bonga, Patung Macan, Kanebo Art Shop, dan 2 karya seni tanpa nama (dipetakan di aplikasi berdasarkan verifikasi manual pemilik data: `osm_id 10168131146` → Koridor Jl. Metro Tanjung Bunga; `osm_id 11922187303` → Tugu Ikan Mas) |

`atraksi_wisata.geojson` punya banyak kolom kosong (hasil ekspor OSM). Aman diabaikan.

### 2b. Data olahan — ringkasan batimetri (`data/processed/`) — [terverifikasi]

| File | Sumber | Metode & Isi |
|---|---|---|
| `batimetri_losari_ringkasan.json` | `data/raw/batimetri/` (Excel USV & DEM TIFF) | Dihasilkan oleh `scripts/prepare_bathymetry.mjs`. Berisi ringkasan **seluruh 8.909 titik USV** (7.113 `QC = OK` + 1.796 `QC = CHECK`, datum resmi **LLWS**), distribusi 6 kelas kedalaman, dan **389 sel grid indikator 15 m** (kedalaman rata-rata/minimum & kemiringan dasar laut) untuk analisis MCDA |

---

## 3. Data parameter (`data/parameter/`) — [terverifikasi, arti kolom sebagian dugaan]

Keduanya mencakup **21 November – 20 Desember 2026**.

| Nama baru | Nama asli | Baris | Kolom | Isi |
|---|---|---|---|---|
| `pasang_surut_terendah.csv` | `Pasang Surut Terendah.csv` | 75 | `Waktu`, `Ketinggian (m)`, `Jenis` | Daftar kejadian puncak pasang dan lembah surut (37 Pasang, 38 Surut). Ketinggian -0,83 s.d. 0,83 m |
| `pasang_surut_tertinggi.csv` | `Pasang Surut Tertinggi.csv` | 4.320 | `Date`, `EST`, `MSL`, `LAT` | Deret waktu tiap 10 menit. `MSL` -0,83 s.d. 0,83; `LAT` 0,05 s.d. 1,72; `EST` 0,64 s.d. 2,30 |

> **Perlu dicek (`ANM-02` & `ANM-03` di `data/ANOMALI.md`):** Penyedia resmi = **PT. Indonav Tech**. Nama file tertukar terhadap isinya (file "Terendah" berisi daftar 75 kejadian ekstrem, file "Tertinggi" berisi deret waktu 10-menitan). Pada deret waktu, `LAT - MSL = +0,88 m` konstan dan `EST - MSL = +1,47 m` konstan, tetapi arti kolom `EST` serta offset pasti antara datum **LLWS** (batimetri) dan **LAT** (CSV pasut) belum terverifikasi, sehingga belum dipakai untuk konversi kedalaman real-time (*Mode Pasang*).

---

## 4. Data mentah — citra satelit (`data/raw/citra_satelit/`) — [terverifikasi]

Sentinel-2 L2A, tanggal 14 November 2026. EPSG:4326, 793 × 526 piksel, resolusi sekitar 10 m, kompresi DEFLATE.
Cakupan: sekitar 119,376–119,448 BT dan 5,163–5,116 LS.

| File (awalan `2026-11-14-00_00_2026-11-14-23_59_Sentinel-2_L2A_`) | Isi | Tipe |
|---|---|---|
| `B02_(Raw).tiff` | Band 2 (biru) | uint16 |
| `B03_(Raw).tiff` | Band 3 (hijau) | uint16 |
| `B04_(Raw).tiff` | Band 4 (merah) | uint16 |
| `B08_(Raw).tiff` | Band 8 (NIR) | uint16 |
| `True_color.tiff` | Komposit warna asli, 3 band | uint16 |

Nilai 65535 muncul sebagai maksimum di tiap band, kemungkinan nilai penanda (NoData atau saturasi). Periksa sebelum menghitung indeks seperti NDVI atau NDWI.

---

## 5. Data mentah — OpenStreetMap Sulawesi (`data/raw/osm_sulawesi/`) — [terverifikasi]

Shapefile dari Geofabrik, diambil per **20 November 2026**, EPSG:4326, lisensi ODbL. Dokumentasi layer: https://download.geofabrik.de/osm-data-in-gis-formats-free.pdf

Tiap layer terdiri atas `.shp`, `.shx`, `.dbf`, `.prj`, `.cpg`. Jangan dipisahkan atau dihapus sebagian. Akhiran `_a_` berarti poligon, tanpa itu berarti titik atau garis.

| Layer | Ukuran `.shp` | Catatan |
|---|---|---|
| `gis_osm_buildings_a_free_1` | **548 MB** (+ `.dbf` 646 MB) | **Sangat besar, sekitar 1,2 GB.** Filter dengan batas wilayah dulu |
| `gis_osm_roads_free_1` | 122 MB (+ `.dbf` 70 MB) | Jaringan jalan |
| `gis_osm_landuse_a_free_1` | 15 MB | Tata guna lahan |
| `gis_osm_waterways_free_1` | 14 MB | Sungai dan saluran |
| `gis_osm_adminareas_a_free_1` | 13 MB | Batas administrasi |
| `gis_osm_places_a_free_1`, `gis_osm_places_free_1` | 9 MB, 0,4 MB | Tempat/permukiman |
| `gis_osm_water_a_free_1` | 6 MB | Badan air |
| `gis_osm_pois_a_free_1`, `gis_osm_pois_free_1` | 3,5 MB, 0,2 MB | Titik kepentingan |
| `gis_osm_protected_areas_a_free_1` | 3 MB | Kawasan lindung |
| `gis_osm_pofw_*`, `gis_osm_traffic_*`, `gis_osm_transport_*`, `gis_osm_natural_*`, `gis_osm_railways_free_1` | di bawah 2 MB | Tempat ibadah, lalu lintas, transportasi, alam, rel |

---

## 5b. Data mentah — Batimetri (`data/raw/batimetri/`) — [terverifikasi]

Data survei kedalaman perairan aktual di depan Anjungan Pantai Losari / selatan Dermaga Kayu Bangkoa, Makassar. **Hanya baca — jangan diubah atau ditimpa.**

| File | Format & Ukuran | CRS & Cakupan | Detail & Hasil Audit |
|---|---|---|---|
| `Pengolahan_Batimetri_USV_RTK_Palem.xlsx` | Excel `.xlsx`, 1,37 MB (5 sheet: `INPUT_CONTROL`, `TIDE_STAFF`, `USV_DATA`, `FIELD_NOTES`, `PROCESSING`) | UTM Zona 50S (`EPSG:32750`), 100% di dalam kotak studi Losari | **Seluruh 8.909 titik pemeruman USV dipakai di semua menu peta** (7.113 `QC = OK` + 1.796 `QC = CHECK`, status QC tampil di popup tiap titik). Datum vertikal resmi: **LLWS** (*Lowest Low Water Spring*). Kolom `Bottom Elevation - Tide (m)` bernilai `-4,166 m` s.d. `+0,330 m` (kedalaman positif di bawah LLWS `0,00 – 4,17 m`) |
| `DEM_Apache_Makassar.tif` | **BigTIFF** (magic=43), 21,87 MB, `3654 × 3600` piksel, `float32`, kompresi DEFLATE tiled `256 × 256`, resolusi `0,1 m × 0,1 m`, NoData `-9999` | **Tag EPSG tidak tertanam (`null`)**; koordinat sesuai UTM Zona 50S (`EPSG:32750`), area `365,4 m × 360,0 m` (~13,15 Ha; `119,401680–119,404962°E`, `-5,141743 s.d. -5,138477°S`) | Permukaan DEM hasil interpolasi survei USV Apache. **Cross-check vs Excel (`Bottom Elevation - Tide (m)`):** selisih rata-rata `+0,0003 m`, MAE `0,0065 m`, **RMSE `0,0133 m` (1,33 cm)**, 98,7% titik dalam toleransi ±5 cm |

---

## 6. Data ringan untuk web (`public/data/`) — [terverifikasi]

Dihasilkan otomatis oleh skrip `scripts/prepare_public_data.mjs` (untuk raster/vektor/pasut) dan `scripts/prepare_bathymetry.mjs` (untuk batimetri USV/DEM & garis pantai Sentinel-2) tanpa mengubah file sumber. Semua sudah dalam **EPSG:4326**. Batas wilayah studi turunan dari gabungan 3 GeoJSON + buffer `0,005°` (~550 m) adalah **`119,38160–119,42102°E`, `-5,16437 s.d. -5,12349°S`** (~4,37 km × 4,52 km).

| File di `public/data/` | Sumber | Metode Olah |
|---|---|---|
| `raster/bahaya_terpadu.png` | `data/processed/raster/bahaya_terpadu.tif` | Reproyeksi UTM 50S (`EPSG:32750`) → `EPSG:4326`, nilai `0` transparan, kelas 1–3 warna standar |
| `raster/potensi_wisata.png` | `data/processed/raster/potensi_wisata_kelass.tif` | Reproyeksi UTM 50S (`EPSG:32750`) → `EPSG:4326`, nilai `0` transparan, kelas 1–3 warna standar |
| `raster/bahaya_banjir.png` | `data/processed/raster/bahaya_banjir.tif` | Crop area studi Losari, NoData `-9999` transparan, gradasi bahaya `0–1` |
| `raster/bahaya_gelombang_abrasi.png` | `data/processed/raster/bahaya_gelombang_abrasi.tif` | Crop area studi Losari, NoData `-9999` transparan, gradasi bahaya `0–1` |
| `raster/bahaya_cuaca_ekstrem.png` | `data/processed/raster/bahaya_cuaca_ekstrem.tif` | Crop area studi Losari, NoData `-999` transparan, gradasi bahaya `0–1` |
| `raster/bahaya_gempa_bumi.png` | `data/processed/raster/bahaya_gempa_bumi.tif` | Crop area studi Losari, NoData `-999` transparan, gradasi bahaya `0–1` (catatan: sumber identik dengan cuaca ekstrem) |
| `raster/fasilitas_umum.png` | `data/processed/raster/fasilitas_umum.tif` | Crop area studi Losari, NoData `-3,4e38` transparan, nilai `0` latar lembut + kelas `500–10000` |
| `vector/zona_wisata.geojson` | `data/processed/vector/zona_wisata_FeaturesToJSON.geojson` | Salin bersih + tambah luas (Ha) & ringkasan per kelas (`Rendah`, `Sedang`, `Tinggi`) |
| `vector/atraksi_wisata.geojson` | `data/processed/vector/atraksi_wisata.geojson` | Bersihkan atribut kosong + normalisasi nama 8 titik atraksi (termasuk 2 karya seni) |
| `vector/zona_mitigasi.geojson` | `data/processed/vector/zona_mitigasi.geojson` | Salin bersih + tambah luas (Ha), warna, & arahan mitigasi 4 zona |
| `parameter/pasang_surut_ekstrem.json` | `data/parameter/pasang_surut_terendah.csv` | Konversi 75 kejadian puncak Pasang & lembah Surut ke JSON |
| `parameter/pasang_surut_deret.json` | `data/parameter/pasang_surut_tertinggi.csv` | Konversi 4.320 baris deret waktu 10-menitan + ringkasan per jam ke JSON |
| `batimetri/bathy_shading.png` | `data/raw/batimetri/DEM_Apache_Makassar.tif` | Downsample 1 m (`366 × 360` px, ~4,2 KB), reproyeksi UTM 50S → `EPSG:4326`, pewarnaan 6 kelas kedalaman LLWS (`<0`, `0–1`, `1–2`, `2–3`, `3–4`, `>4 m`) |
| `batimetri/bathy_contours.geojson` | `data/raw/batimetri/DEM_Apache_Makassar.tif` | Marching-squares kontur kedalaman interval `0,5 m` (indeks tebal tiap `1,0 m`), 15 garis + 9 label (~9,4 KB) |
| `batimetri/soundings_lod.json` | `data/raw/batimetri/Pengolahan_Batimetri_USV_RTK_Palem.xlsx` | Memuat **seluruh 8.909 titik survei** (`allPoints`, 7.113 OK + 1.796 CHECK) + 4 level label *shoal-biased*: `z15` (39), `z16` (120), `z17` (299), `z18` (533) (~381 KB) |
| `batimetri/losari_land.png` | `data/raw/citra_satelit/` (`B03` & `B08` Sentinel-2) | Masker daratan/laut NDWI resolusi 10 m (`440 × 450` px, ~6,7 KB) untuk latar Mode Peta Laut (`#f6e9ac` daratan, `#a5924d` garis pantai) |
| `batimetri/bathy_summary.json` | Excel USV + DEM TIFF | Metadata datum LLWS, batas studi, distribusi kelas kedalaman, dan 389 sel grid indikator 15 m (~78,5 KB) untuk UI & `/api/mcda` |
| `batimetri/suitability_grid.json` | `DEM_Apache_Makassar.tif` + `src/lib/kesesuaian-pelabuhan.ts` | Dihasilkan oleh `scripts/prepare_port_suitability.mjs`. Grid kedalaman ringan (cell ~5 m, ~72,6 KB) + statistik luas per kelas untuk query klik Kesesuaian Pelabuhan |
| `batimetri/suitability_ukc10.png`, `suitability_ukc15.png`, `suitability_ukc20.png` | `DEM_Apache_Makassar.tif` (`scripts/prepare_port_suitability.mjs`) | 3 overlay PNG klasifikasi deterministik Kesesuaian Pelabuhan berbasis draft + Gross UKC 10%, 15% (default), dan 20% (~4,1 KB per berkas) |
| `manifest.json` | Semua sumber di atas | Metadata koordinat batas (`bounds`), legenda, dan statistik ringkas untuk antarmuka publik |

---

## 7. Foto destinasi wisata (`public/images/destinasi/` & `thumb/`) — [terverifikasi]

Seluruh 8 foto asli berformat JPEG (`snake_case`, < 400 KB) tidak diubah, dan 8 thumbnail ringan lebar `480 px` (9,8–29,4 KB/berkas, total 177,9 KB) dibuat di `public/images/destinasi/thumb/` oleh `scripts/prepare_destinasi_thumbs.mjs` memakai `sharp`. Digunakan untuk kartu hover & klik di **Zona Potensial Wisata** dan **Peta Interaktif** (tanpa kredit foto sesuai arahan pemilik data; metadata terpusat di `src/lib/destinasi.ts`):

| File Asli (`destinasi/`) | Dimensi & Ukuran Asli | Thumbnail (`destinasi/thumb/`) | Pemetaan ke Titik Atraksi |
|---|---|---|---|
| `gedung_mulo.jpg` | 1200 × 676 (135 KB) | `gedung_mulo.jpg` (18,9 KB) | Gedung Mulo |
| `jalan_metro_tanjung_bunga.jpg` | 1200 × 675 (313 KB) | `jalan_metro_tanjung_bunga.jpg` (28,3 KB) | Koridor Jl. Metro Tanjung Bunga (`osm_id 10168131146`, verifikasi manual) |
| `kanebo_art_shop_makassar.jpg` | 1360 × 1020 (379 KB) | `kanebo_art_shop_makassar.jpg` (25,2 KB) | Kanebo Art Shop Makassar |
| `museum_kota_makassar.jpg` | 678 × 452 (85 KB) | `museum_kota_makassar.jpg` (29,1 KB) | Museum Kota Makassar |
| `patung_tedong_bonga.jpg` | 600 × 450 (63 KB) | `patung_tedong_bonga.jpg` (19,8 KB) | Patung Tedong Bonga |
| `taman_patung_macan.jpg` | 1024 × 576 (72 KB) | `taman_patung_macan.jpg` (29,4 KB) | Patung Macan |
| `tugu_ikan_mas.jpg` | 736 × 1635 (111 KB) | `tugu_ikan_mas.jpg` (21,8 KB) | Tugu Ikan Mas (`osm_id 11922187303`, verifikasi manual) |
| `tugu_sultan_hasanuddin.jpg` | 1024 × 539 (43 KB) | `tugu_sultan_hasanuddin.jpg` (9,8 KB) | Tugu Sultan Hasanuddin |

---

## Catatan untuk pengerjaan berikutnya
- Jalankan ulang `node scripts/prepare_public_data.mjs` setiap kali ada pembaruan file di `data/processed/` atau `data/parameter/`.
- Jalankan ulang `NODE_OPTIONS=--max-old-space-size=4096 node scripts/prepare_bathymetry.mjs` lalu `node scripts/prepare_port_suitability.mjs` setiap kali ada pembaruan data batimetri di `data/raw/batimetri/`.
- Jalankan ulang `node scripts/prepare_destinasi_thumbs.mjs` bila ada foto destinasi baru di `public/images/destinasi/`.
- Catat setiap file baru yang dibuat di dokumen ini, lengkap dengan sumber, CRS, dan metode pembuatannya.
