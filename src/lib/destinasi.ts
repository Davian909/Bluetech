/**
 * Registry Tunggal Data Destinasi Wisata Kawasan Pantai Losari (Spesifikasi 4.4).
 *
 * Setiap destinasi memiliki 1 catatan baku berisi:
 *   id, osmId, name, category, originalPhoto, thumbnail, alt, shortDescription,
 *   longDescription, credit (null sesuai keputusan pemilik data), dan verified.
 *
 * Foto asli berada di public/images/destinasi/ (tidak diubah);
 * thumbnail 480 px berada di public/images/destinasi/thumb/ (dibangkitkan lewat sharp).
 */

export interface DestinationRecord {
  id: string;
  osmId: string;
  name: string;
  category: string;
  originalPhoto: string | null;
  thumbnail: string | null;
  alt: string;
  /** Ringkas 1–2 baris untuk kartu hover */
  shortDescription: string;
  /** Deskripsi lebih lengkap untuk kartu klik (pin) & daftar destinasi */
  longDescription: string;
  /** Kredit/sumber foto bila ada; null = dikecualikan sesuai arahan pemilik proyek */
  credit: string | null;
  /** True bila teks sepenuhnya terverifikasi dari atribut data OSM / fakta pasti */
  verified: boolean;
  /** Catatan peninjauan bila ada bagian hasil pemetaan manual / perlu cek pemilik */
  verificationNote?: string;
}

export const DESTINASI_LOSARI: DestinationRecord[] = [
  {
    id: "atr-1",
    osmId: "1333197829",
    name: "Gedung Mulo",
    category: "Museum / Cagar Budaya",
    originalPhoto: "/images/destinasi/gedung_mulo.jpg",
    thumbnail: "/images/destinasi/thumb/gedung_mulo.jpg",
    alt: "Tampak depan Gedung Mulo Makassar",
    shortDescription:
      "Bangunan cagar budaya di pusat Kota Makassar yang tercatat pada atribut OSM sebagai objek museum.",
    longDescription:
      "Gedung Mulo tercatat di OpenStreetMap (osm_id 1333197829, tourism=museum) sebagai salah satu objek wisata sejarah di sisi timur Kawasan Pantai Losari, mendukung koridor wisata budaya Kota Makassar.",
    credit: null,
    verified: true,
  },
  {
    id: "atr-2",
    osmId: "2077058728",
    name: "Kanebo Art Shop Makassar",
    category: "Galeri & Karya Seni",
    originalPhoto: "/images/destinasi/kanebo_art_shop_makassar.jpg",
    thumbnail: "/images/destinasi/thumb/kanebo_art_shop_makassar.jpg",
    alt: "Gerai dan karya seni di Kanebo Art Shop Makassar",
    shortDescription:
      "Gerai karya seni di sisi utara koridor Pantai Losari (terdata OSM sebagai titik artwork).",
    longDescription:
      "Kanebo Art Shop Makassar terdata pada OpenStreetMap (osm_id 2077058728, tourism=artwork) di dekat koridor Jl. Penghibur utara, memperkaya daya tarik wisata seni dan cenderamata lokal.",
    credit: null,
    verified: true,
  },
  {
    id: "atr-3",
    osmId: "10168131146",
    name: "Koridor Jl. Metro Tanjung Bunga",
    category: "Koridor Pesisir & Karya Seni",
    originalPhoto: "/images/destinasi/jalan_metro_tanjung_bunga.jpg",
    thumbnail: "/images/destinasi/thumb/jalan_metro_tanjung_bunga.jpg",
    alt: "Pemandangan koridor Jalan Metro Tanjung Bunga Makassar",
    shortDescription:
      "Titik karya seni publik di koridor Jl. Metro Tanjung Bunga arah selatan Pantai Losari.",
    longDescription:
      "Titik OpenStreetMap tanpa nama (osm_id 10168131146, artwork_type=graffiti) yang dipetakan melalui verifikasi manual pemilik proyek ke kawasan Koridor Jl. Metro Tanjung Bunga sebagai akses wisata pesisir selatan.",
    credit: null,
    verified: false,
    verificationNote: "Nama & foto berasal dari verifikasi manual titik OSM tanpa nama (osm_id 10168131146).",
  },
  {
    id: "atr-4",
    osmId: "10699282990",
    name: "Patung Tedong Bonga",
    category: "Patung / Monumen Budaya",
    originalPhoto: "/images/destinasi/patung_tedong_bonga.jpg",
    thumbnail: "/images/destinasi/thumb/patung_tedong_bonga.jpg",
    alt: "Patung Tedong Bonga di Anjungan Toraja Pantai Losari",
    shortDescription:
      "Patung kerbau belang khas Toraja yang berdiri di Anjungan Toraja, Pantai Losari.",
    longDescription:
      "Patung Tedong Bonga merupakan landmark budaya di Anjungan Toraja, Pantai Losari, Kota Makassar (terdokumentasi langsung pada atribut deskripsi OpenStreetMap, osm_id 10699282990).",
    credit: null,
    verified: true,
  },
  {
    id: "atr-5",
    osmId: "11922187303",
    name: "Tugu Ikan Mas",
    category: "Monumen & Karya Seni",
    originalPhoto: "/images/destinasi/tugu_ikan_mas.jpg",
    thumbnail: "/images/destinasi/thumb/tugu_ikan_mas.jpg",
    alt: "Monumen Tugu Ikan Mas berwarna emas di atas kolam pantul CPI Makassar",
    shortDescription:
      "Monumen ikonik sepasang ikan berwarna emas di ruang publik pesisir Centre Point of Indonesia (CPI).",
    longDescription:
      "Titik OpenStreetMap tanpa nama (osm_id 11922187303, artwork_type=sculpture) yang dipetakan melalui verifikasi manual pemilik proyek sebagai Tugu Ikan Mas — monumen sepasang ikan emas di kawasan pesisir CPI, Pantai Losari.",
    credit: null,
    verified: false,
    verificationNote: "Nama & foto berasal dari verifikasi manual titik OSM tanpa nama (osm_id 11922187303).",
  },
  {
    id: "atr-6",
    osmId: "12824935757",
    name: "Tugu Sultan Hasanuddin",
    category: "Monumen Sejarah",
    originalPhoto: "/images/destinasi/tugu_sultan_hasanuddin.jpg",
    thumbnail: "/images/destinasi/thumb/tugu_sultan_hasanuddin.jpg",
    alt: "Monumen Tugu Sultan Hasanuddin Makassar",
    shortDescription:
      "Monumen penghormatan Pahlawan Nasional Sultan Hasanuddin dekat koridor utara Pantai Losari.",
    longDescription:
      "Tugu Sultan Hasanuddin tercatat di OpenStreetMap (osm_id 12824935757, artwork_type=statue) sebagai landmark sejarah utama di kawasan Ujung Pandang, berdekatan dengan koridor pesisir utara Pantai Losari.",
    credit: null,
    verified: true,
  },
  {
    id: "atr-7",
    osmId: "12824935762",
    name: "Patung Macan",
    category: "Taman & Patung Publik",
    originalPhoto: "/images/destinasi/taman_patung_macan.jpg",
    thumbnail: "/images/destinasi/thumb/taman_patung_macan.jpg",
    alt: "Area taman dan Patung Macan Makassar",
    shortDescription:
      "Landmark patung publik di taman kota dekat koridor pesisir Ujung Pandang.",
    longDescription:
      "Patung Macan tercatat pada OpenStreetMap (osm_id 12824935762, artwork_type=statue) sebagai titik ruang publik dan landmark taman kota di sekitar sisi utara Kawasan Pantai Losari.",
    credit: null,
    verified: true,
  },
  {
    id: "atr-8",
    osmId: "13203610381",
    name: "Museum Kota Makassar",
    category: "Museum Sejarah",
    originalPhoto: "/images/destinasi/museum_kota_makassar.jpg",
    thumbnail: "/images/destinasi/thumb/museum_kota_makassar.jpg",
    alt: "Gedung Museum Kota Makassar",
    shortDescription:
      "Museum sejarah Kota Makassar yang dikelola Pemerintah Kota Makassar di dekat Pantai Losari.",
    longDescription:
      "Museum Kota Makassar (tercatat di OSM osm_id 13203610381, tourism=museum, operator: Pemerintah Kota Makassar) menyajikan koleksi sejarah kota dan warisan maritim Makassar.",
    credit: null,
    verified: true,
  },
];

const BY_OSM = new Map(DESTINASI_LOSARI.map((d) => [d.osmId, d]));
const BY_ID = new Map(DESTINASI_LOSARI.map((d) => [d.id, d]));

export function resolveDestinationRecord(item: {
  id?: string;
  osm_id?: string | null;
  name: string;
  kategori?: string;
  deskripsi?: string;
}): DestinationRecord {
  const code = String(item.osm_id ?? "").trim().replace(/^n/i, "");
  if (code && BY_OSM.has(code)) return BY_OSM.get(code)!;
  const codeLower = code.toLowerCase();
  if (codeLower && BY_ID.has(codeLower)) return BY_ID.get(codeLower)!;
  const idLower = String(item.id ?? "").trim().toLowerCase();
  if (idLower && BY_ID.has(idLower)) return BY_ID.get(idLower)!;

  const low = item.name.toLowerCase();
  if (low.includes("mulo")) return BY_OSM.get("1333197829")!;
  if (low.includes("kanebo")) return BY_OSM.get("2077058728")!;
  if (low.includes("tedong")) return BY_OSM.get("10699282990")!;
  if (low.includes("hasanuddin")) return BY_OSM.get("12824935757")!;
  if (low.includes("macan")) return BY_OSM.get("12824935762")!;
  if (low.includes("museum kota")) return BY_OSM.get("13203610381")!;
  if (low.includes("tanjung bunga") || low.includes("grafiti")) return BY_OSM.get("10168131146")!;
  if (
    low.includes("ikan mas") ||
    low.includes("patung pesisir") ||
    low.includes("instalasi pesisir") ||
    low.includes("patung/instalasi")
  ) {
    return BY_OSM.get("11922187303")!;
  }

  return {
    id: item.id || item.name,
    osmId: code,
    name: item.name,
    category: item.kategori || "Atraksi Wisata",
    originalPhoto: null,
    thumbnail: null,
    alt: `Foto ${item.name}`,
    shortDescription: item.deskripsi || "Titik atraksi wisata pada Kawasan Pantai Losari.",
    longDescription: item.deskripsi || "Titik atraksi wisata pada Kawasan Pantai Losari.",
    credit: null,
    verified: false,
  };
}
