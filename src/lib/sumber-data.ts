/**
 * Registry Tunggal Provenance & Transparansi Sumber Data — Bluetech (Spesifikasi 5.1).
 *
 * Satu sumber kebenaran untuk Panel Layer, Legenda, Popup, Beranda, dan Halaman
 * "Sumber Data & Metode" agar status data ("asli" | "olahan" | "simulasi"), sumber,
 * datum vertikal, dan catatan kualitas tidak pernah saling bertentangan.
 */

export type DataProvenanceStatus = "asli" | "olahan" | "simulasi";

export interface DatasetProvenanceRecord {
  id: string;
  name: string;
  status: DataProvenanceStatus;
  source: string;
  provider: string;
  date: string;
  crs: string;
  verticalDatum: string;
  license: string;
  processingScript: string;
  lastUpdated: string;
  qualityNote: string | null;
  publiclyShown: boolean;
}

export const APP_METADATA_INFO = {
  version: "1.2.0",
  lastUpdated: "12 Desember 2026",
  responsibleParty: "Kelompok 3 Proyek Konsultansi (Mahasiswa)",
  studyAreaName: "Kawasan Pantai Losari dan Perairan Sekitarnya, Kota Makassar",
  studyAreaBbox: "119,38160° – 119,42102° BT · 5,12349° – 5,16437° LS (~4,37 × 4,52 km)",
  surveyAreaBbox: "119,40168° – 119,40496° BT · 5,13848° – 5,14174° LS (365,4 × 360,0 m; ~13,15 Ha)",
};

export const DATA_PROVENANCE_REGISTRY: DatasetProvenanceRecord[] = [
  {
    id: "batimetri_excel_usv",
    name: "Titik Sounding Batimetri USV (8.909 titik)",
    status: "asli",
    source: "Pengolahan_Batimetri_USV_RTK_Palem.xlsx (sheet USV_DATA, kolom Bottom Elevation - Tide)",
    provider: "PT. Indonav Tech",
    date: "2026",
    crs: "EPSG:32750 → EPSG:4326",
    verticalDatum: "LLWS (Lowest Low Water Spring)",
    license: "Data Mitra Proyek Konsultansi (PT. Indonav Tech)",
    processingScript: "scripts/prepare_bathymetry.mjs",
    lastUpdated: "2026-12-12",
    qualityNote:
      "Mencakup 7.113 titik QC=OK dan 1.796 titik QC=CHECK; status QC ditampilkan pada popup tiap titik. Cakupan terbatas pada area survei 365×360 m.",
    publiclyShown: true,
  },
  {
    id: "batimetri_dem_tiff",
    name: "Shading Kedalaman & Kontur Isobath 0,5 m (DEM)",
    status: "olahan",
    source: "DEM_Apache_Makassar.tif (BigTIFF float32, resolusi asli 0,1 m)",
    provider: "PT. Indonav Tech",
    date: "2026",
    crs: "EPSG:32750 (tanpa tag CRS di header TIFF) → EPSG:4326",
    verticalDatum: "LLWS (Lowest Low Water Spring)",
    license: "Data Mitra Proyek Konsultansi (PT. Indonav Tech)",
    processingScript: "scripts/prepare_bathymetry.mjs",
    lastUpdated: "2026-12-12",
    qualityNote:
      "Tag CRS header TIFF kosong; keselarasan UTM 50S dicek lewat uji konsistensi internal terhadap 886 sampel Excel USV (RMSE 1,12 cm; bukan validasi independen karena DEM berasal dari survei yang sama). Cakupan terbatas pada area survei 365×360 m.",
    publiclyShown: true,
  },
  {
    id: "kesesuaian_pelabuhan",
    name: "Zona Kesesuaian Perairan untuk Pelabuhan (UKC 10/15/20%)",
    status: "olahan",
    source: "Klasifikasi deterministik DEM_Apache_Makassar.tif & cross-check sounding USV",
    provider: "Olahan Tim Bluetech (Kelompok 3 Prokon) dari data PT. Indonav Tech",
    date: "2026",
    crs: "EPSG:4326",
    verticalDatum: "LLWS (Lowest Low Water Spring)",
    license: "Karya Akademik Proyek Konsultansi",
    processingScript: "scripts/prepare_port_suitability.mjs",
    lastUpdated: "2026-12-12",
    qualityNote:
      "Kesesuaian awal berbasis kedalaman (draft + gross UKC); belum mencakup lebar kolam putar, arus, gelombang, dan sedimentasi.",
    publiclyShown: true,
  },
  {
    id: "bahaya_terpadu",
    name: "Raster Bahaya Terpadu (Kelas 1–3)",
    status: "olahan",
    source: "data/processed/raster/bahaya_terpadu.tif",
    provider: "inaRISK (BNPB) / Olahan GIS proyek",
    date: "2026",
    crs: "EPSG:32750 → EPSG:4326",
    verticalDatum: "Tidak berlaku (indeks kelas)",
    license: "Data olahan akademik",
    processingScript: "scripts/prepare_public_data.mjs",
    lastUpdated: "2026-11-25",
    qualityNote: "Perlu verifikasi metode pembobotan kelas 1–3 dari sumber aslinya (lihat data/ANOMALI.md).",
    publiclyShown: true,
  },
  {
    id: "bahaya_banjir",
    name: "Raster Indeks Bahaya Banjir (0–1)",
    status: "olahan",
    source: "data/processed/raster/bahaya_banjir.tif",
    provider: "inaRISK (BNPB) / Olahan GIS proyek",
    date: "2026",
    crs: "EPSG:4326",
    verticalDatum: "Tidak berlaku (indeks 0–1)",
    license: "Data olahan akademik",
    processingScript: "scripts/prepare_public_data.mjs",
    lastUpdated: "2026-11-25",
    qualityNote: "Arti skala indeks 0–1 dan metode normalisasi dicatat sebagai perlu verifikasi.",
    publiclyShown: true,
  },
  {
    id: "bahaya_gelombang_abrasi",
    name: "Raster Bahaya Gelombang Ekstrem & Abrasi (0–1)",
    status: "olahan",
    source: "data/processed/raster/bahaya_gelombang_abrasi.tif",
    provider: "inaRISK (BNPB) / Olahan GIS proyek",
    date: "2026",
    crs: "EPSG:4326",
    verticalDatum: "Tidak berlaku (indeks 0–1)",
    license: "Data olahan akademik",
    processingScript: "scripts/prepare_public_data.mjs",
    lastUpdated: "2026-11-25",
    qualityNote: "Arti skala indeks 0–1 dicatat sebagai perlu verifikasi.",
    publiclyShown: true,
  },
  {
    id: "bahaya_cuaca_gempa_duplikat",
    name: "Raster Cuaca Ekstrem & Gempa Bumi (Disembunyikan Sementara)",
    status: "olahan",
    source: "bahaya_cuaca_ekstrem.tif & bahaya_gempa_bumi.tif",
    provider: "inaRISK (BNPB) / Olahan GIS proyek",
    date: "2026",
    crs: "EPSG:4326",
    verticalDatum: "Tidak berlaku",
    license: "Data olahan akademik",
    processingScript: "scripts/prepare_public_data.mjs",
    lastUpdated: "2026-11-25",
    qualityNote:
      "PERLU VERIFIKASI: Kedua file sumber identik byte-per-byte (hash MD5 sama). Disembunyikan dari dropdown bahaya publik agar tidak menyesatkan.",
    publiclyShown: false,
  },
  {
    id: "potensi_wisata_raster",
    name: "Raster Kelas Potensi Wisata (10 m)",
    status: "olahan",
    source: "data/processed/raster/potensi_wisata_kelass.tif",
    provider: "Olahan GIS proyek",
    date: "2026",
    crs: "EPSG:32750 → EPSG:4326",
    verticalDatum: "Tidak berlaku (kelas 1–3)",
    license: "Data olahan akademik",
    processingScript: "scripts/prepare_public_data.mjs",
    lastUpdated: "2026-11-25",
    qualityNote: "Tersedia di grup Lanjutan (terlipat) pada panel layer.",
    publiclyShown: true,
  },
  {
    id: "fasilitas_umum_raster",
    name: "Raster Fasilitas Umum (Khusus Admin)",
    status: "olahan",
    source: "data/processed/raster/fasilitas_umum.tif",
    provider: "Olahan GIS proyek",
    date: "2026",
    crs: "EPSG:4326",
    verticalDatum: "Tidak berlaku",
    license: "Data olahan akademik",
    processingScript: "scripts/prepare_public_data.mjs",
    lastUpdated: "2026-11-25",
    qualityNote:
      "PERLU VERIFIKASI: Makna nilai diskrit (0, 500, 2000, 3000, 3200, 6000, 10000) belum terkonfirmasi sehingga sementara hanya diakses Admin.",
    publiclyShown: false,
  },
  {
    id: "zona_wisata_geojson",
    name: "Poligon Zona Potensial Wisata (3 kelas)",
    status: "olahan",
    source: "data/processed/vector/zona_wisata_FeaturesToJSON.geojson",
    provider: "Olahan GIS proyek / OSM / BIG",
    date: "2026",
    crs: "EPSG:4326",
    verticalDatum: "Tidak berlaku",
    license: "Data olahan akademik",
    processingScript: "scripts/prepare_public_data.mjs",
    lastUpdated: "2026-11-25",
    qualityNote: null,
    publiclyShown: true,
  },
  {
    id: "atraksi_wisata_geojson",
    name: "Titik Atraksi Wisata (8 destinasi + foto & thumbnail)",
    status: "asli",
    source: "data/processed/vector/atraksi_wisata.geojson & public/images/destinasi/",
    provider: "OpenStreetMap (ODbL) & dokumentasi proyek",
    date: "20 Nov 2026",
    crs: "EPSG:4326",
    verticalDatum: "Tidak berlaku",
    license: "© OpenStreetMap contributors (ODbL); foto visualisasi tanpa kredit sesuai arahan pemilik",
    processingScript: "scripts/prepare_public_data.mjs & scripts/prepare_destinasi_thumbs.mjs",
    lastUpdated: "2026-12-12",
    qualityNote:
      "2 titik karya seni tanpa nama di OSM (osm_id 10168131146 & 11922187303) dipetakan manual ke Koridor Jl. Metro Tanjung Bunga & Tugu Ikan Mas.",
    publiclyShown: true,
  },
  {
    id: "zona_mitigasi_geojson",
    name: "Poligon Zona Mitigasi Bencana & Sempadan Pantai (4 zona)",
    status: "olahan",
    source: "data/processed/vector/zona_mitigasi.geojson",
    provider: "inaRISK (BNPB) / BIG / Olahan GIS proyek",
    date: "2026",
    crs: "EPSG:4326",
    verticalDatum: "Tidak berlaku",
    license: "Data olahan akademik",
    processingScript: "scripts/prepare_public_data.mjs",
    lastUpdated: "2026-11-25",
    qualityNote: null,
    publiclyShown: true,
  },
  {
    id: "pasang_surut_csv",
    name: "Data Pasang Surut Pesisir (21 Nov – 20 Des 2026)",
    status: "asli",
    source: "pasang_surut_terendah.csv (75 ekstrem) & pasang_surut_tertinggi.csv (4.320 deret 10 mnt)",
    provider: "PT. Indonav Tech",
    date: "21 Nov – 20 Des 2026",
    crs: "Non-spasial",
    verticalDatum: "MSL, LAT, & EST (kolom EST & offset LLWS–LAT perlu verifikasi)",
    license: "Data Mitra Proyek Konsultansi (PT. Indonav Tech)",
    processingScript: "scripts/prepare_public_data.mjs",
    lastUpdated: "2026-11-25",
    qualityNote:
      "Nama kedua file CSV tertukar terhadap isinya; makna pasti kolom EST & selisih datum LLWS–LAT masih perlu verifikasi sehingga belum dipakai untuk konversi kedalaman real-time.",
    publiclyShown: true,
  },
  {
    id: "sentinel2_land_mask",
    name: "Masker Garis Pantai & Daratan Peta Laut (10 m)",
    status: "olahan",
    source: "Sentinel-2 L2A B03 & B08 (14 Nov 2026, NDWI)",
    provider: "Copernicus Sentinel-2 (ESA)",
    date: "14 Nov 2026",
    crs: "EPSG:4326",
    verticalDatum: "Tidak berlaku",
    license: "Copernicus Sentinel Data (Open Access)",
    processingScript: "scripts/prepare_bathymetry.mjs",
    lastUpdated: "2026-11-25",
    qualityNote: null,
    publiclyShown: true,
  },
  {
    id: "mcda_pelengkap_simulasi",
    name: "10 Indikator Pelengkap MCDA (Arus, Gelombang, Angin, Ekosistem, Akses, Tata Ruang)",
    status: "simulasi",
    source: "Model pendekatan lokal pada src/lib/analysis-engine.ts & /api/mcda",
    provider: "Simulasi internal aplikasi Bluetech",
    date: "2026",
    crs: "EPSG:4326 (grid 15 m pada area survei batimetri)",
    verticalDatum: "Tidak berlaku",
    license: "Karya Akademik Proyek Konsultansi",
    processingScript: "src/lib/analysis-engine.ts",
    lastUpdated: "2026-12-12",
    qualityNote:
      "Berstatus SIMULASI karena belum tersedia data spasial lokal resolusi 15 m untuk 10 parameter tersebut; hanya Kedalaman & Kemiringan yang berasal dari data batimetri asli.",
    publiclyShown: true,
  },
  {
    id: "laporan_warga_db",
    name: "Laporan Kondisi Pesisir dari Masyarakat",
    status: "asli",
    source: "Database aplikasi (Prisma — PostgreSQL Neon / SQLite lokal)",
    provider: "Partisipasi masyarakat via formulir Lapor Masyarakat",
    date: "Berjalan (real-time)",
    crs: "EPSG:4326 (pendekatan sub-lokasi Losari)",
    verticalDatum: "Tidak berlaku",
    license: "Data operasional aplikasi Bluetech",
    processingScript: "src/app/api/reports/route.ts",
    lastUpdated: "2026-12-12",
    qualityNote: "Laporan yang dikirim dari antarmuka publik otomatis masuk ke antrean review di halaman Admin.",
    publiclyShown: true,
  },
];

export const REFERENCE_CITATIONS = [
  {
    id: "pianc-121",
    title: "PIANC Report No. 121 (2014) — Harbour Approach Channels: Design Guidelines",
    scope:
      "Rujukan internasional komponen Gross Under Keel Clearance (UKC) dan kisaran praktik awal 10% (perairan terlindung), 15% (semi-terlindung), hingga 20% (perairan terbuka/bergelombang) dari sarat kapal.",
    verificationStatus: "Terverifikasi (ringkasan pedoman)",
  },
  {
    id: "pm-129-2016",
    title:
      "Peraturan Menteri Perhubungan RI Nomor PM 129 Tahun 2016 (diubah dengan PM 40 Tahun 2021) tentang Alur-Pelayaran di Laut dan Bangunan dan/atau Instalasi di Perairan",
    scope:
      "Mengatur perencanaan kedalaman perairan/daerah olah gerak dengan memperhatikan UKC serta data survei hidro-oseanografi, serta batas keselamatan operasional minimum UKC 10% dari sarat kapal (kecuali izin Syahbandar).",
    verificationStatus: "Verifikasi pasal dan angka terhadap naskah resmi Kemhub sebelum kajian teknis",
  },
  {
    id: "gt-draft-todo",
    title: "[TODO] Tabel konversi tipikal Draft vs GT armada kapal lokal Sulawesi Selatan / Makassar",
    scope:
      "Kisaran GT yang ditampilkan pada kelas kapal diberi label 'indikatif, belum bersumber'; klasifikasi zona tetap 100% ditentukan oleh rentang draft + UKC.",
    verificationStatus: "TODO — perlu rujukan statistik armada pelabuhan lokal",
  },
];

/** Daftar pustaka open-source utama yang dibaca langsung dari package.json */
export const OPEN_SOURCE_LICENSES = [
  { name: "Next.js (v16.1.1)", license: "MIT", role: "Framework React & API Server" },
  { name: "React & React DOM (v19.0.0)", license: "MIT", role: "Antarmuka komponen interaktif" },
  { name: "Leaflet (v1.9.4) & React-Leaflet (v5.0.0)", license: "BSD-2-Clause / Hippocratic-2.1", role: "Peta interaktif & canvas soundings" },
  { name: "Tailwind CSS (v4)", license: "MIT", role: "Sistem gaya & tema terang/gelap" },
  { name: "Radix UI & shadcn/ui", license: "MIT", role: "Komponen dialog, slider, checkbox aksesibel" },
  { name: "Lucide React (v0.525.0)", license: "ISC", role: "Ikon antarmuka" },
  { name: "Recharts (v2.15.4)", license: "MIT", role: "Grafik pasang surut & sensitivitas MCDA" },
  { name: "Prisma Client (v6.11.1)", license: "Apache-2.0", role: "ORM database laporan warga & manajemen data" },
  { name: "Sharp (v0.34.3)", license: "Apache-2.0", role: "Pembuatan thumbnail foto destinasi 480 px" },
  { name: "Zod (v4.0.2)", license: "MIT", role: "Validasi skema input API" },
];
