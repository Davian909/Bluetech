#!/usr/bin/env node
/**
 * Bluetech — Skrip Pra-Proses Batimetri Nyata Kawasan Pantai Losari (Node.js murni)
 * ---------------------------------------------------------------------------------
 * Membaca (READ-ONLY) dari data/raw/:
 *   1. data/raw/batimetri/Pengolahan_Batimetri_USV_RTK_Palem.xlsx (SELURUH 8.909 titik: 7.113 QC=OK + 1.796 QC=CHECK, Bottom Elevation - Tide, datum LLWS)
 *   2. data/raw/batimetri/DEM_Apache_Makassar.tif (BigTIFF 0,1 m UTM 50S -> reproyeksi EPSG:4326)
 *   3. data/raw/citra_satelit/Sentinel-2 L2A B03 & B08 (masker daratan datar kuning untuk Mode Peta Laut)
 *
 * Menghasilkan aset web ringan (< 500 KB) di public/data/batimetri/:
 *   - soundings_lod.json      (seluruh 8.909 titik survei + 4 tingkat zoom shoal-biased)
 *   - bathy_shading.png       (overlay gradasi 6 kelas kedalaman gaya peta laut)
 *   - bathy_contours.geojson  (kontur isobath interval 0,5 m, indeks tebal tiap 1,0 m)
 *   - losari_land.png         (daratan kuning datar & garis pantai nyata Sentinel-2 10 m)
 *   - bathy_summary.json      (statistik, kelas kedalaman, grid indikator 24x24, label kontur, tempat OSM)
 * Serta salinan ringkasan olahan di data/processed/batimetri_losari_ringkasan.json.
 *
 * Cara menjalankan ulang:
 *   NODE_OPTIONS=--max-old-space-size=4096 node scripts/prepare_bathymetry.mjs
 */

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const ROOT = process.cwd();
const OUT_WEB_DIR = path.join(ROOT, "public", "data", "batimetri");
const OUT_PROC_DIR = path.join(ROOT, "data", "processed");
const XLSX_PATH = path.join(ROOT, "data", "raw", "batimetri", "Pengolahan_Batimetri_USV_RTK_Palem.xlsx");
const TIFF_PATH = path.join(ROOT, "data", "raw", "batimetri", "DEM_Apache_Makassar.tif");
const SAT_B03 = path.join(
  ROOT,
  "data",
  "raw",
  "citra_satelit",
  "2026-11-14-00_00_2026-11-14-23_59_Sentinel-2_L2A_B03_(Raw).tiff",
);
const SAT_B08 = path.join(
  ROOT,
  "data",
  "raw",
  "citra_satelit",
  "2026-11-14-00_00_2026-11-14-23_59_Sentinel-2_L2A_B08_(Raw).tiff",
);

// Bounding box wilayah studi turunan dari gabungan 3 GeoJSON + buffer 0,005 deg (~550 m)
const STUDY_BBOX = {
  minLon: 119.3816,
  maxLon: 119.42102,
  minLat: -5.16437,
  maxLat: -5.12349,
};

const DEPTH_CLASSES = [
  { id: "above", label: "< 0 m (Di atas LLWS)", min: -Infinity, max: 0, color: "#e8dfb8", rgba: [232, 223, 184, 215], scoreWisata: 20, scoreMitigasi: 90 },
  { id: "c0_1", label: "0,0 – 1,0 m (Sangat Dangkal)", min: 0, max: 1, color: "#d7f0eb", rgba: [215, 240, 235, 232], scoreWisata: 60, scoreMitigasi: 95 },
  { id: "c1_2", label: "1,0 – 2,0 m (Dangkal)", min: 1, max: 2, color: "#b4e2dc", rgba: [180, 226, 220, 232], scoreWisata: 95, scoreMitigasi: 85 },
  { id: "c2_3", label: "2,0 – 3,0 m (Dangkal Menengah)", min: 2, max: 3, color: "#86cde0", rgba: [134, 205, 224, 232], scoreWisata: 100, scoreMitigasi: 70 },
  { id: "c3_4", label: "3,0 – 4,0 m (Menengah)", min: 3, max: 4, color: "#58b0d4", rgba: [88, 176, 212, 236], scoreWisata: 85, scoreMitigasi: 55 },
  { id: "c4p", label: "> 4,0 m (Relatif Dalam)", min: 4, max: Infinity, color: "#358ab8", rgba: [53, 138, 184, 242], scoreWisata: 75, scoreMitigasi: 40 },
];

function classifyDepth(depthPos) {
  for (const cls of DEPTH_CLASSES) {
    if (depthPos >= cls.min && depthPos < cls.max) return cls;
  }
  return DEPTH_CLASSES[DEPTH_CLASSES.length - 1];
}

/* ==================== 1. Proyeksi UTM 50S <-> WGS 84 ==================== */

function utm50sToWgs84(easting, northing) {
  const a = 6378137.0;
  const e2 = 0.00669437999014;
  const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
  const k0 = 0.9996;
  const x = easting - 500000.0;
  const y = northing - 10000000.0;
  const M = y / k0;
  const mu = M / (a * (1 - e2 / 4 - (3 * e2 * e2) / 64 - (5 * e2 ** 3) / 256));
  const phi1 =
    mu +
    ((3 * e1) / 2 - (27 * e1 ** 3) / 32) * Math.sin(2 * mu) +
    ((21 * e1 ** 2) / 16 - (55 * e1 ** 4) / 32) * Math.sin(4 * mu) +
    ((151 * e1 ** 3) / 96) * Math.sin(6 * mu) +
    ((1097 * e1 ** 4) / 512) * Math.sin(8 * mu);
  const ep2 = e2 / (1 - e2);
  const sinP = Math.sin(phi1);
  const cosP = Math.cos(phi1);
  const tanP = Math.tan(phi1);
  const N1 = a / Math.sqrt(1 - e2 * sinP * sinP);
  const T1 = tanP * tanP;
  const C1 = ep2 * cosP * cosP;
  const R1 = (a * (1 - e2)) / Math.pow(1 - e2 * sinP * sinP, 1.5);
  const D = x / (N1 * k0);
  const lat =
    phi1 -
    ((N1 * tanP) / R1) *
      ((D * D) / 2 -
        ((5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * D ** 4) / 24 +
        ((61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep2 - 3 * C1 * C1) * D ** 6) / 720);
  const lon =
    (117 * Math.PI) / 180 +
    (D -
      ((1 + 2 * T1 + C1) * D ** 3) / 6 +
      ((5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep2 + 24 * T1 * T1) * D ** 5) / 120) /
      cosP;
  return { lat: (lat * 180) / Math.PI, lon: (lon * 180) / Math.PI };
}

function wgs84ToUtm50s(latDeg, lonDeg) {
  const a = 6378137.0;
  const e2 = 0.00669437999014;
  const ep2 = e2 / (1 - e2);
  const k0 = 0.9996;
  const lat = (latDeg * Math.PI) / 180;
  const lon = (lonDeg * Math.PI) / 180;
  const lon0 = (117 * Math.PI) / 180;
  const N = a / Math.sqrt(1 - e2 * Math.sin(lat) ** 2);
  const T = Math.tan(lat) ** 2;
  const C = ep2 * Math.cos(lat) ** 2;
  const A = Math.cos(lat) * (lon - lon0);
  const M =
    a *
    ((1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256) * lat -
      ((3 * e2) / 8 + (3 * e2 ** 2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * lat) +
      ((15 * e2 ** 2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * lat) -
      ((35 * e2 ** 3) / 3072) * Math.sin(6 * lat));
  const easting =
    500000 +
    k0 * N * (A + ((1 - T + C) * A ** 3) / 6 + ((5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5) / 120);
  const northing =
    10000000 +
    k0 *
      (M +
        N *
          Math.tan(lat) *
          ((A * A) / 2 +
            ((5 - T + 9 * C + 4 * C * C) * A ** 4) / 24 +
            ((61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6) / 720));
  return { easting, northing };
}

/* ==================== 2. Encoder PNG RGBA Minimal ==================== */

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}
function encodePngRgba(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, pngChunk("IHDR", ihdr), pngChunk("IDAT", idat), pngChunk("IEND", Buffer.alloc(0))]);
}

/* ==================== 3. Pembaca BigTIFF & Classic TIFF ==================== */

function openTiff(filePath) {
  const fd = fs.openSync(filePath, "r");
  const hdr = Buffer.alloc(16);
  fs.readSync(fd, hdr, 0, 16, 0);
  const le = hdr.toString("ascii", 0, 2) === "II";
  const r16 = (b, o) => (le ? b.readUInt16LE(o) : b.readUInt16BE(o));
  const r32 = (b, o) => (le ? b.readUInt32LE(o) : b.readUInt32BE(o));
  const r64u = (b, o) => Number(le ? b.readBigUInt64LE(o) : b.readBigUInt64BE(o));
  const r64f = (b, o) => (le ? b.readDoubleLE(o) : b.readDoubleBE(o));

  const magic = r16(hdr, 2);
  const isBig = magic === 43;
  const ifdOff = isBig ? r64u(hdr, 8) : r32(hdr, 4);

  let numEntries;
  let entrySize;
  let start;
  if (isBig) {
    const b8 = Buffer.alloc(8);
    fs.readSync(fd, b8, 0, 8, ifdOff);
    numEntries = r64u(b8, 0);
    entrySize = 20;
    start = ifdOff + 8;
  } else {
    const b2 = Buffer.alloc(2);
    fs.readSync(fd, b2, 0, 2, ifdOff);
    numEntries = r16(b2, 0);
    entrySize = 12;
    start = ifdOff + 2;
  }

  const ebuf = Buffer.alloc(numEntries * entrySize);
  fs.readSync(fd, ebuf, 0, ebuf.length, start);
  const TS = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 11: 4, 12: 8, 16: 8, 18: 8 };
  const tags = {};
  const inlineMax = isBig ? 8 : 4;

  for (let i = 0; i < numEntries; i++) {
    const o = i * entrySize;
    const tag = r16(ebuf, o);
    const type = r16(ebuf, o + 2);
    const count = isBig ? r64u(ebuf, o + 4) : r32(ebuf, o + 4);
    const valPos = isBig ? o + 12 : o + 8;
    const total = count * (TS[type] || 1);
    let raw;
    if (total <= inlineMax) {
      raw = ebuf.subarray(valPos, valPos + total);
    } else {
      const off = isBig ? r64u(ebuf, valPos) : r32(ebuf, valPos);
      raw = Buffer.alloc(total);
      fs.readSync(fd, raw, 0, total, off);
    }
    if (type === 2) tags[tag] = raw.toString("utf8").replace(/\0+$/, "");
    else if (type === 3) tags[tag] = count === 1 ? r16(raw, 0) : Array.from({ length: count }, (_, k) => r16(raw, k * 2));
    else if (type === 4) tags[tag] = count === 1 ? r32(raw, 0) : Array.from({ length: count }, (_, k) => r32(raw, k * 4));
    else if (type === 16 || type === 18) tags[tag] = count === 1 ? r64u(raw, 0) : Array.from({ length: count }, (_, k) => r64u(raw, k * 8));
    else if (type === 12) tags[tag] = count === 1 ? r64f(raw, 0) : Array.from({ length: count }, (_, k) => r64f(raw, k * 8));
  }

  const width = tags[256];
  const height = tags[257];
  const bps = Array.isArray(tags[258]) ? tags[258][0] : tags[258];
  const compression = tags[259];
  const sf = Array.isArray(tags[339]) ? tags[339][0] : (tags[339] ?? 1);
  const tileW = tags[322];
  const tileH = tags[323];
  const rowsPerStrip = tags[278];
  const ps = tags[33550];
  const tp = tags[33922];
  const x0 = tp[3] - tp[0] * ps[0];
  const y0 = tp[4] + tp[1] * ps[1];
  const offsets = tileW ? (Array.isArray(tags[324]) ? tags[324] : [tags[324]]) : (Array.isArray(tags[273]) ? tags[273] : [tags[273]]);
  const counts = tileW ? (Array.isArray(tags[325]) ? tags[325] : [tags[325]]) : (Array.isArray(tags[279]) ? tags[279] : [tags[279]]);
  const tilesAcross = tileW ? Math.ceil(width / tileW) : 0;
  const dtype = sf === 3 && bps === 32 ? "float32" : sf === 1 && bps === 16 ? "uint16" : "uint8";
  const nodata = tags[42113] !== undefined ? Number(tags[42113]) : null;
  const cache = new Map();

  function getChunk(idx) {
    let b = cache.get(idx);
    if (b) return b;
    const len = counts[idx];
    if (!len) return null;
    b = Buffer.alloc(len);
    fs.readSync(fd, b, 0, len, offsets[idx]);
    if (compression === 8 || compression === 32946) b = zlib.inflateSync(b);
    if (cache.size > 64) cache.clear();
    cache.set(idx, b);
    return b;
  }

  function samplePx(col, row) {
    if (col < 0 || col >= width || row < 0 || row >= height) return NaN;
    let buf;
    let idx;
    if (tileW) {
      const tc = Math.floor(col / tileW);
      const tr = Math.floor(row / tileH);
      buf = getChunk(tr * tilesAcross + tc);
      if (!buf) return NaN;
      idx = (row - tr * tileH) * tileW + (col - tc * tileW);
    } else {
      const strip = Math.floor(row / rowsPerStrip);
      buf = getChunk(strip);
      if (!buf) return NaN;
      idx = (row - strip * rowsPerStrip) * width + col;
    }
    const v =
      dtype === "float32"
        ? le ? buf.readFloatLE(idx * 4) : buf.readFloatBE(idx * 4)
        : dtype === "uint16"
          ? le ? buf.readUInt16LE(idx * 2) : buf.readUInt16BE(idx * 2)
          : buf[idx];
    if (!Number.isFinite(v)) return NaN;
    if (nodata !== null && (v === nodata || (Math.abs(nodata) > 1e20 && Math.abs(v) > 1e20))) return NaN;
    return v;
  }

  function sampleWorld(x, y) {
    const col = Math.floor((x - x0) / ps[0]);
    const row = Math.floor((y0 - y) / ps[1]);
    return samplePx(col, row);
  }

  return {
    width,
    height,
    x0,
    y0,
    ps,
    extent: { xmin: x0, xmax: x0 + width * ps[0], ymin: y0 - height * ps[1], ymax: y0 },
    samplePx,
    sampleWorld,
    close: () => fs.closeSync(fd),
  };
}

/* ==================== 4. Pembaca XLSX USV_DATA (QC = OK) ==================== */

function readExcelSoundings(filePath) {
  const buf = fs.readFileSync(filePath);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  const cdCount = buf.readUInt16LE(eocd + 10);
  const cdOff = buf.readUInt32LE(eocd + 16);
  const entries = new Map();
  let p = cdOff;
  for (let i = 0; i < cdCount; i++) {
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const nl = buf.readUInt16LE(p + 28);
    const el = buf.readUInt16LE(p + 30);
    const cl = buf.readUInt16LE(p + 32);
    const lfh = buf.readUInt32LE(p + 42);
    entries.set(buf.toString("utf8", p + 46, p + 46 + nl), { method, compSize, lfh });
    p += 46 + nl + el + cl;
  }
  const readText = (name) => {
    const e = entries.get(name);
    const start = e.lfh + 30 + buf.readUInt16LE(e.lfh + 26) + buf.readUInt16LE(e.lfh + 28);
    const comp = buf.subarray(start, start + e.compSize);
    return (e.method === 0 ? comp : zlib.inflateRawSync(comp)).toString("utf8");
  };
  const wbXml = readText("xl/workbook.xml");
  const relsXml = readText("xl/_rels/workbook.xml.rels");
  const relMap = {};
  for (const m of relsXml.matchAll(/Id="([^"]+)"[^>]*Target="([^"]+)"/g)) {
    relMap[m[1]] = m[2].startsWith("/") ? m[2].slice(1) : (m[2].startsWith("xl/") ? m[2] : `xl/${m[2]}`);
  }
  let usvTarget = "";
  for (const m of wbXml.matchAll(/<sheet[^>]*name="([^"]+)"[^>]*r:id="([^"]+)"/g)) {
    if (m[1] === "USV_DATA") usvTarget = relMap[m[2]];
  }
  const ss = [...readText("xl/sharedStrings.xml").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
    [...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join(""),
  );
  const xml = readText(usvTarget);
  const allPoints = [];
  let totalRows = 0;
  let countOk = 0;
  let countCheck = 0;

  for (const rm of xml.matchAll(/<row[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)) {
    const rNum = Number(rm[1]);
    if (rNum === 1) continue;
    totalRows++;
    const c = {};
    for (const cm of rm[2].matchAll(/<c\s+r="([A-Z]+)\d+"([^>]*)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const col = cm[1];
      const tm = cm[2].match(/t="([^"]+)"/);
      const t = tm ? tm[1] : "";
      const inner = cm[3] || "";
      if (t === "s") {
        const vm = inner.match(/<v>(\d+)<\/v>/);
        c[col] = vm ? ss[Number(vm[1])] : "";
      } else {
        const vm = inner.match(/<v>([^<]*)<\/v>/);
        c[col] = vm ? (Number.isFinite(Number(vm[1])) && t !== "str" ? Number(vm[1]) : vm[1]) : null;
      }
    }
    const qc = String(c.K ?? "").trim().toUpperCase();
    const isOk = qc === "OK" ? 1 : 0;
    const x = Number(c.B);
    const y = Number(c.C);
    const rawDepth = Number(c.E);
    const botTide = Number(c.H);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(botTide)) continue;
    const { lat, lon } = utm50sToWgs84(x, y);
    if (
      lon < STUDY_BBOX.minLon || lon > STUDY_BBOX.maxLon ||
      lat < STUDY_BBOX.minLat || lat > STUDY_BBOX.maxLat
    ) continue;

    if (isOk) countOk++;
    else countCheck++;

    // Kedalaman positif terhadap datum LLWS = -Bottom Elevation Tide
    const depthLlws = -botTide;
    allPoints.push({ x, y, lat, lon, depth: depthLlws, rawDepth, isOk });
  }
  return { totalRows, countOk, countCheck, allPoints };
}

/* ==================== 5. Marching Squares Kontur Isobath ==================== */

function extractContours(grid, w, h, bounds, levels) {
  const features = [];
  const contourLabels = [];
  const { minLon, maxLon, minLat, maxLat } = bounds;
  const toLon = (cx) => minLon + ((cx + 0.5) / w) * (maxLon - minLon);
  const toLat = (cy) => maxLat - ((cy + 0.5) / h) * (maxLat - minLat);

  const simplifyDP = (pts, eps) => {
    if (pts.length <= 2) return pts;
    let maxD = 0;
    let idx = 0;
    const [ax, ay] = pts[0];
    const [bx, by] = pts[pts.length - 1];
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy || 1e-18;
    for (let i = 1; i < pts.length - 1; i++) {
      const t = Math.max(0, Math.min(1, ((pts[i][0] - ax) * dx + (pts[i][1] - ay) * dy) / len2));
      const d = Math.hypot(pts[i][0] - (ax + t * dx), pts[i][1] - (ay + t * dy));
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > eps) {
      const l = simplifyDP(pts.slice(0, idx + 1), eps);
      const r = simplifyDP(pts.slice(idx), eps);
      return [...l.slice(0, -1), ...r];
    }
    return [pts[0], pts[pts.length - 1]];
  };

  const lineLengthMeters = (pts) => {
    let m = 0;
    for (let i = 1; i < pts.length; i++) {
      const dLon = (pts[i][0] - pts[i - 1][0]) * 110900;
      const dLat = (pts[i][1] - pts[i - 1][1]) * 110574;
      m += Math.hypot(dLon, dLat);
    }
    return m;
  };

  for (const level of levels) {
    const segs = [];
    const interp = (x1, y1, v1, x2, y2, v2) => {
      const t = Math.abs(v2 - v1) < 1e-9 ? 0.5 : (level - v1) / (v2 - v1);
      return [x1 + t * (x2 - x1), y1 + t * (y2 - y1)];
    };

    for (let y = 0; y < h - 1; y++) {
      for (let x = 0; x < w - 1; x++) {
        const v0 = grid[y * w + x]; // TL
        const v1 = grid[y * w + x + 1]; // TR
        const v2 = grid[(y + 1) * w + x + 1]; // BR
        const v3 = grid[(y + 1) * w + x]; // BL
        if (!Number.isFinite(v0) || !Number.isFinite(v1) || !Number.isFinite(v2) || !Number.isFinite(v3)) continue;

        const b0 = v0 >= level ? 8 : 0;
        const b1 = v1 >= level ? 4 : 0;
        const b2 = v2 >= level ? 2 : 0;
        const b3 = v3 >= level ? 1 : 0;
        const code = b0 | b1 | b2 | b3;
        if (code === 0 || code === 15) continue;

        const top = () => interp(x, y, v0, x + 1, y, v1);
        const right = () => interp(x + 1, y, v1, x + 1, y + 1, v2);
        const bottom = () => interp(x, y + 1, v3, x + 1, y + 1, v2);
        const left = () => interp(x, y, v0, x, y + 1, v3);

        switch (code) {
          case 1: case 14: segs.push([left(), bottom()]); break;
          case 2: case 13: segs.push([bottom(), right()]); break;
          case 3: case 12: segs.push([left(), right()]); break;
          case 4: case 11: segs.push([top(), right()]); break;
          case 5: segs.push([left(), top()], [bottom(), right()]); break;
          case 6: case 9: segs.push([top(), bottom()]); break;
          case 7: case 8: segs.push([left(), top()]); break;
          case 10: segs.push([top(), right()], [left(), bottom()]); break;
        }
      }
    }

    // Rangkai segmen yang bertemu ujungnya menjadi polyline kontinu
    const keyOf = (pt) => `${Math.round(pt[0] * 100)},${Math.round(pt[1] * 100)}`;
    const adj = new Map();
    segs.forEach((s, idx) => {
      const k0 = keyOf(s[0]);
      const k1 = keyOf(s[1]);
      if (!adj.has(k0)) adj.set(k0, []);
      if (!adj.has(k1)) adj.set(k1, []);
      adj.get(k0).push({ idx, end: 0 });
      adj.get(k1).push({ idx, end: 1 });
    });

    const used = new Uint8Array(segs.length);
    const polylines = [];
    for (let i = 0; i < segs.length; i++) {
      if (used[i]) continue;
      used[i] = 1;
      const chain = [segs[i][0], segs[i][1]];
      // Perpanjang ke depan
      while (true) {
        const tailKey = keyOf(chain[chain.length - 1]);
        const next = (adj.get(tailKey) || []).find((e) => !used[e.idx]);
        if (!next) break;
        used[next.idx] = 1;
        chain.push(next.end === 0 ? segs[next.idx][1] : segs[next.idx][0]);
      }
      // Perpanjang ke belakang
      while (true) {
        const headKey = keyOf(chain[0]);
        const prev = (adj.get(headKey) || []).find((e) => !used[e.idx]);
        if (!prev) break;
        used[prev.idx] = 1;
        chain.unshift(prev.end === 0 ? segs[prev.idx][1] : segs[prev.idx][0]);
      }
      const wgs = chain.map(([cx, cy]) => [+toLon(cx).toFixed(6), +toLat(cy).toFixed(6)]);
      const simp = simplifyDP(wgs, 0.000018); // ~2 meter toleransi
      const lenM = lineLengthMeters(simp);
      if (simp.length >= 3 && lenM >= 18) {
        polylines.push({ coords: simp, lenM });
      }
    }

    polylines.sort((a, b) => b.lenM - a.lenM);
    const isIndex = Math.abs(level - Math.round(level)) < 1e-6;
    let labelsAdded = 0;
    for (const pl of polylines) {
      features.push({
        type: "Feature",
        properties: {
          depth_m: level,
          label: isIndex ? `${level}` : `${level.toFixed(1)}`,
          is_index: isIndex,
          datum: "LLWS",
        },
        geometry: {
          type: "LineString",
          coordinates: pl.coords,
        },
      });
      if (labelsAdded < 2 && pl.lenM >= (isIndex ? 45 : 70)) {
        const mid = pl.coords[Math.floor(pl.coords.length / 2)];
        contourLabels.push({
          lat: mid[1],
          lon: mid[0],
          depth: level,
          text: isIndex ? `${level}` : `${level.toFixed(1)}`,
          isIndex,
        });
        labelsAdded++;
      }
    }
  }

  return {
    geojson: { type: "FeatureCollection", features },
    contourLabels,
  };
}

/* ==================== 6. Masker Daratan Nyata dari Sentinel-2 (10 m) ==================== */

function generateSentinelLandMask() {
  if (!fs.existsSync(SAT_B03) || !fs.existsSync(SAT_B08)) return null;
  const b03 = openTiff(SAT_B03);
  const b08 = openTiff(SAT_B08);

  // Gunakan area studi ber-buffer (dipotong ke irisan cakupan Sentinel-2)
  const bounds = {
    minLon: Math.max(STUDY_BBOX.minLon, b03.extent.xmin),
    maxLon: Math.min(STUDY_BBOX.maxLon, b03.extent.xmax),
    minLat: Math.max(STUDY_BBOX.minLat, b03.extent.ymin),
    maxLat: Math.min(STUDY_BBOX.maxLat, b03.extent.ymax),
  };

  const w = 440;
  const h = 450;
  const land = new Uint8Array(w * h);

  for (let y = 0; y < h; y++) {
    const lat = bounds.maxLat - ((y + 0.5) / h) * (bounds.maxLat - bounds.minLat);
    for (let x = 0; x < w; x++) {
      const lon = bounds.minLon + ((x + 0.5) / w) * (bounds.maxLon - bounds.minLon);
      const g = b03.sampleWorld(lon, lat);
      const nir = b08.sampleWorld(lon, lat);
      if (!Number.isFinite(g) || !Number.isFinite(nir) || g === 65535 || nir === 65535 || g + nir === 0) continue;
      const ndwi = (g - nir) / (g + nir);
      if (ndwi < 0.02) land[y * w + x] = 1;
    }
  }
  b03.close();
  b08.close();

  // Filter mayoritas 3x3 (hilangkan bintik 1 piksel di laut)
  const clean = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      let sum = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) sum += land[(y + dy) * w + (x + dx)];
      clean[y * w + x] = sum >= 5 ? 1 : 0;
    }
  }

  // Gambar PNG: daratan kuning datar (#f6e9ac) + garis pantai cokelat keemasan (#a5924d)
  const rgba = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!clean[i]) continue;
      let isEdge = false;
      for (let dy = -1; dy <= 1 && !isEdge; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const ny = y + dy;
          const nx = x + dx;
          if (ny >= 0 && ny < h && nx >= 0 && nx < w && !clean[ny * w + nx]) {
            isEdge = true;
            break;
          }
        }
      }
      const p = i * 4;
      if (isEdge) {
        rgba[p] = 165; rgba[p + 1] = 146; rgba[p + 2] = 77; rgba[p + 3] = 245;
      } else {
        rgba[p] = 246; rgba[p + 1] = 233; rgba[p + 2] = 172; rgba[p + 3] = 238;
      }
    }
  }
  const png = encodePngRgba(w, h, rgba);
  const outPath = path.join(OUT_WEB_DIR, "losari_land.png");
  fs.writeFileSync(outPath, png);
  return {
    url: "/data/batimetri/losari_land.png",
    bounds: [[bounds.minLat, bounds.minLon], [bounds.maxLat, bounds.maxLon]],
    bytes: png.length,
    px: [w, h],
  };
}

/* ==================== 7. Eksekusi Utama ==================== */

function main() {
  fs.mkdirSync(OUT_WEB_DIR, { recursive: true });
  fs.mkdirSync(OUT_PROC_DIR, { recursive: true });

  console.log("[batimetri] 1/4 Membaca SELURUH baris Excel USV (QC=OK + QC=CHECK)...");
  const { totalRows, countOk, countCheck, allPoints } = readExcelSoundings(XLSX_PATH);
  console.log(`  -> Total baris: ${totalRows}, dipakai seluruhnya: ${allPoints.length} (QC=OK: ${countOk}, QC=CHECK: ${countCheck})`);

  console.log("[batimetri] 2/4 Membaca BigTIFF DEM_Apache_Makassar.tif (streaming tile -> 1 m EPSG:4326)...");
  const dem = openTiff(TIFF_PATH);
  const sw = utm50sToWgs84(dem.extent.xmin, dem.extent.ymin);
  const ne = utm50sToWgs84(dem.extent.xmax, dem.extent.ymax);
  const demBounds = {
    minLon: +sw.lon.toFixed(6),
    maxLon: +ne.lon.toFixed(6),
    minLat: +sw.lat.toFixed(6),
    maxLat: +ne.lat.toFixed(6),
  };

  // Grid reproyeksi ~1 m (366 x 360) langsung di EPSG:4326
  const gw = 366;
  const gh = 360;
  const depthGrid = new Float32Array(gw * gh);
  depthGrid.fill(NaN);

  const rgba = Buffer.alloc(gw * gh * 4);
  const classCountsDem = Object.fromEntries(DEPTH_CLASSES.map((c) => [c.id, 0]));
  let demValid = 0;
  let demMin = Infinity;
  let demMax = -Infinity;
  let demSum = 0;

  for (let y = 0; y < gh; y++) {
    const lat = demBounds.maxLat - ((y + 0.5) / gh) * (demBounds.maxLat - demBounds.minLat);
    for (let x = 0; x < gw; x++) {
      const lon = demBounds.minLon + ((x + 0.5) / gw) * (demBounds.maxLon - demBounds.minLon);
      const { easting, northing } = wgs84ToUtm50s(lat, lon);
      const elev = dem.sampleWorld(easting, northing);
      if (!Number.isFinite(elev)) continue;
      // Elevasi negatif = kedalaman positif di bawah LLWS
      const dPos = -elev;
      depthGrid[y * gw + x] = dPos;
      demValid++;
      demSum += dPos;
      if (dPos < demMin) demMin = dPos;
      if (dPos > demMax) demMax = dPos;

      const cls = classifyDepth(dPos);
      classCountsDem[cls.id]++;
      const p = (y * gw + x) * 4;
      rgba[p] = cls.rgba[0];
      rgba[p + 1] = cls.rgba[1];
      rgba[p + 2] = cls.rgba[2];
      rgba[p + 3] = cls.rgba[3];
    }
  }

  // Simpan PNG shading batimetri
  const shadingPng = encodePngRgba(gw, gh, rgba);
  fs.writeFileSync(path.join(OUT_WEB_DIR, "bathy_shading.png"), shadingPng);
  console.log(`  -> bathy_shading.png: ${(shadingPng.length / 1024).toFixed(1)} KB (${gw}x${gh}, ${demValid} piksel valid)`);

  // Haluskan sedikit untuk ekstraksi kontur isobath yang rapi (2 pass box blur 3x3, abaikan NaN)
  let smooth = new Float32Array(depthGrid);
  for (let pass = 0; pass < 2; pass++) {
    const next = new Float32Array(gw * gh);
    next.fill(NaN);
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const center = smooth[y * gw + x];
        if (!Number.isFinite(center)) continue;
        let s = 0;
        let cnt = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const ny = y + dy;
            const nx = x + dx;
            if (ny >= 0 && ny < gh && nx >= 0 && nx < gw) {
              const v = smooth[ny * gw + nx];
              if (Number.isFinite(v)) { s += v; cnt++; }
            }
          }
        }
        next[y * gw + x] = cnt > 0 ? s / cnt : center;
      }
    }
    smooth = next;
  }

  console.log("[batimetri] 3/4 Mengekstrak kontur isobath 0,5 m & penipisan soundings multi-zoom...");
  const contourLevels = [0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0];
  const { geojson: contoursGeo, contourLabels } = extractContours(smooth, gw, gh, demBounds, contourLevels);
  const contoursStr = JSON.stringify(contoursGeo);
  fs.writeFileSync(path.join(OUT_WEB_DIR, "bathy_contours.geojson"), contoursStr, "utf8");
  console.log(`  -> bathy_contours.geojson: ${(contoursStr.length / 1024).toFixed(1)} KB (${contoursGeo.features.length} garis, ${contourLabels.length} label)`);

  // Hitung shoal-biased LOD + ekspor SELURUH 8.909 titik (QC=OK & QC=CHECK)
  const lodConfig = [
    { key: "z15", cellM: 50 },
    { key: "z16", cellM: 25 },
    { key: "z17", cellM: 15 },
    { key: "z18", cellM: 10 },
  ];
  const toTuple = (pt) => {
    const tv = dem.sampleWorld(pt.x, pt.y);
    const tiffDepth = Number.isFinite(tv) ? +(-tv).toFixed(2) : null;
    // Format kompak per titik: [lat, lon, depthLlws, tiffDepthOrNull, rawDepth, qcOkFlag]
    return [+pt.lat.toFixed(6), +pt.lon.toFixed(6), +pt.depth.toFixed(2), tiffDepth, +pt.rawDepth.toFixed(2), pt.isOk];
  };

  const lodOut = {};
  for (const cfg of lodConfig) {
    const cells = new Map();
    for (const pt of allPoints) {
      const k = `${Math.floor(pt.x / cfg.cellM)},${Math.floor(pt.y / cfg.cellM)}`;
      const existing = cells.get(k);
      // Shoal-biased: simpan titik terdangkal (depth terkecil) per sel
      if (!existing || pt.depth < existing.depth) {
        cells.set(k, pt);
      }
    }
    lodOut[cfg.key] = [...cells.values()].map(toTuple);
  }
  const allTuples = allPoints.map(toTuple);

  // Hitung statistik Excel (SELURUH 8.909 titik) & cross-check
  const sortedDepths = allPoints.map((p) => p.depth).sort((a, b) => a - b);
  const excelClassCounts = Object.fromEntries(DEPTH_CLASSES.map((c) => [c.id, 0]));
  let sumD = 0;
  let ccN = 0;
  let ccSqErr = 0;
  let ccAbsErr = 0;
  for (let i = 0; i < allPoints.length; i++) {
    const pt = allPoints[i];
    sumD += pt.depth;
    excelClassCounts[classifyDepth(pt.depth).id]++;
    if (i % 10 === 0) {
      const tv = dem.sampleWorld(pt.x, pt.y);
      if (Number.isFinite(tv)) {
        const diff = -tv - pt.depth;
        ccN++;
        ccAbsErr += Math.abs(diff);
        ccSqErr += diff * diff;
      }
    }
  }
  dem.close();

  // Hitung grid indikator 24x24 (kedalaman & kemiringan nyata untuk mesin analisis MCDA)
  const indW = 24;
  const indH = 24;
  const indicatorCells = [];
  let slopeSum = 0;
  let slopeMax = 0;
  let slopeCnt = 0;
  for (let gy = 0; gy < indH; gy++) {
    const y0 = Math.floor((gy / indH) * gh);
    const y1 = Math.floor(((gy + 1) / indH) * gh);
    const lat = demBounds.maxLat - ((gy + 0.5) / indH) * (demBounds.maxLat - demBounds.minLat);
    for (let gx = 0; gx < indW; gx++) {
      const x0 = Math.floor((gx / indW) * gw);
      const x1 = Math.floor(((gx + 1) / indW) * gw);
      const lon = demBounds.minLon + ((gx + 0.5) / indW) * (demBounds.maxLon - demBounds.minLon);
      let s = 0;
      let cnt = 0;
      let dMinCell = Infinity;
      let dMaxCell = -Infinity;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const v = depthGrid[y * gw + x];
          if (!Number.isFinite(v)) continue;
          s += v;
          cnt++;
          if (v < dMinCell) dMinCell = v;
          if (v > dMaxCell) dMaxCell = v;
        }
      }
      if (cnt < 10) continue;
      const meanD = s / cnt;
      // Estimasi kemiringan lokal (derajat) dari rentang kedalaman dalam sel ~15 m
      const spanM = 15;
      const slopeDeg = Math.min(25, (Math.atan((dMaxCell - dMinCell) / spanM) * 180) / Math.PI);
      slopeSum += slopeDeg;
      if (slopeDeg > slopeMax) slopeMax = slopeDeg;
      slopeCnt++;
      const cls = classifyDepth(meanD);
      indicatorCells.push({
        lat: +lat.toFixed(6),
        lon: +lon.toFixed(6),
        depth: +meanD.toFixed(2),
        slope: +slopeDeg.toFixed(2),
        classId: cls.id,
        scoreWisata: cls.scoreWisata,
        scoreMitigasi: cls.scoreMitigasi,
      });
    }
  }

  const avgWisataScore = indicatorCells.length
    ? +(indicatorCells.reduce((a, c) => a + c.scoreWisata, 0) / indicatorCells.length).toFixed(1)
    : 0;
  const avgMitigasiScore = indicatorCells.length
    ? +(indicatorCells.reduce((a, c) => a + c.scoreMitigasi, 0) / indicatorCells.length).toFixed(1)
    : 0;

  const lodPayload = {
    datum: "LLWS",
    sourceExcel: "data/raw/batimetri/Pengolahan_Batimetri_USV_RTK_Palem.xlsx",
    qcFilter: "ALL",
    totalValidPoints: allPoints.length,
    qcOkCount: countOk,
    qcCheckCount: countCheck,
    bounds: [[demBounds.minLat, demBounds.minLon], [demBounds.maxLat, demBounds.maxLon]],
    levels: lodOut,
    allPoints: allTuples,
  };
  const lodStr = JSON.stringify(lodPayload);
  fs.writeFileSync(path.join(OUT_WEB_DIR, "soundings_lod.json"), lodStr, "utf8");
  console.log(
    `  -> soundings_lod.json: ${(lodStr.length / 1024).toFixed(1)} KB (all:${allTuples.length}, z15:${lodOut.z15.length}, z16:${lodOut.z16.length}, z17:${lodOut.z17.length}, z18:${lodOut.z18.length})`,
  );

  console.log("[batimetri] 4/4 Membuat masker daratan kuning nyata Sentinel-2 (10 m) & ringkasan...");
  const landMask = generateSentinelLandMask();
  if (landMask) {
    console.log(`  -> losari_land.png: ${(landMask.bytes / 1024).toFixed(1)} KB (${landMask.px[0]}x${landMask.px[1]})`);
  }

  const summary = {
    generatedAt: new Date().toISOString(),
    title: "Peta Laut Pantai Losari – Kedalaman Perairan",
    datum: "LLWS",
    datumFull: "Lowest Low Water Spring (LLWS)",
    disclaimer: "Bukan untuk navigasi pelayaran",
    studyAreaBounds: [[STUDY_BBOX.minLat, STUDY_BBOX.minLon], [STUDY_BBOX.maxLat, STUDY_BBOX.maxLon]],
    surveyBounds: [[demBounds.minLat, demBounds.minLon], [demBounds.maxLat, demBounds.maxLon]],
    surveyCenter: [+((demBounds.minLat + demBounds.maxLat) / 2).toFixed(6), +((demBounds.minLon + demBounds.maxLon) / 2).toFixed(6)],
    surveySpanMeters: [365.4, 360.0],
    surveyAreaHa: 13.15,
    sources: {
      excel: {
        file: "data/raw/batimetri/Pengolahan_Batimetri_USV_RTK_Palem.xlsx",
        sheet: "USV_DATA",
        column: "Bottom Elevation - Tide (m)",
        totalRows,
        usedPoints: allPoints.length,
        usedQcOk: countOk,
        includedQcCheck: countCheck,
        excludedQcCheck: 0,
        crsSource: "EPSG:32750",
        depthMinM: +sortedDepths[0].toFixed(2),
        depthMedianM: +sortedDepths[Math.floor(sortedDepths.length / 2)].toFixed(2),
        depthMeanM: +(sumD / allPoints.length).toFixed(2),
        depthMaxM: +sortedDepths[sortedDepths.length - 1].toFixed(2),
      },
      tiff: {
        file: "data/raw/batimetri/DEM_Apache_Makassar.tif",
        format: "BigTIFF float32 (0,1 m -> 1 m web)",
        crsSource: "EPSG:32750 (tanpa tag CRS tertanam)",
        validPixels1m: demValid,
        depthMinM: +demMin.toFixed(2),
        depthMeanM: +(demSum / Math.max(1, demValid)).toFixed(2),
        depthMaxM: +demMax.toFixed(2),
      },
      crossCheck: {
        sampledPoints: ccN,
        maeM: ccN ? +(ccAbsErr / ccN).toFixed(4) : null,
        rmseM: ccN ? +Math.sqrt(ccSqErr / ccN).toFixed(4) : null,
      },
    },
    assets: {
      shadingUrl: "/data/batimetri/bathy_shading.png",
      contoursUrl: "/data/batimetri/bathy_contours.geojson",
      soundingsUrl: "/data/batimetri/soundings_lod.json",
      landMask,
    },
    contourIntervalM: 0.5,
    indexContourIntervalM: 1.0,
    contourLevels,
    contourLabels,
    depthClasses: DEPTH_CLASSES.map((c) => ({
      id: c.id,
      label: c.label,
      color: c.color,
      scoreWisata: c.scoreWisata,
      scoreMitigasi: c.scoreMitigasi,
      excelPoints: excelClassCounts[c.id],
      excelPct: +((excelClassCounts[c.id] / allPoints.length) * 100).toFixed(1),
      demPixels1m: classCountsDem[c.id],
      demPct: +((classCountsDem[c.id] / Math.max(1, demValid)) * 100).toFixed(1),
    })),
    indicatorSummary: {
      validGridCells: indicatorCells.length,
      meanDepthM: +(sumD / allPoints.length).toFixed(2),
      meanSlopeDeg: slopeCnt ? +(slopeSum / slopeCnt).toFixed(2) : 0,
      maxSlopeDeg: +slopeMax.toFixed(2),
      avgScoreWisata: avgWisataScore,
      avgScoreMitigasi: avgMitigasiScore,
    },
    // Nama tempat nyata dari OSM Sulawesi & area Pantai Losari (untuk label Peta Laut)
    chartPlaces: [
      { name: "Selat Makassar", lat: -5.1455, lon: 119.3875, size: "lg", source: "Geografi setempat" },
      { name: "Pulau Lae-Lae", lat: -5.1373, lon: 119.3920, size: "md", source: "OSM (Lae-Lae)" },
      { name: "Makassar", lat: -5.1343, lon: 119.4124, size: "md", source: "OSM" },
      { name: "Losari", lat: -5.1461, lon: 119.4109, size: "md", source: "OSM" },
      { name: "Anjungan Pantai Losari", lat: -5.1422, lon: 119.4076, size: "sm", source: "Kawasan studi" },
      { name: "Dermaga Kayu Bangkoa", lat: -5.1376, lon: 119.4044, size: "sm", source: "OSM" },
      { name: "Dermaga Pannyua", lat: -5.1338, lon: 119.4030, size: "sm", source: "OSM" },
      { name: "Bulogading", lat: -5.1357, lon: 119.4057, size: "sm", source: "OSM" },
      { name: "Maloku", lat: -5.1412, lon: 119.4089, size: "sm", source: "OSM" },
      { name: "Mariso", lat: -5.1599, lon: 119.4105, size: "sm", source: "OSM" },
      { name: "Lego-Lego", lat: -5.1460, lon: 119.4032, size: "sm", source: "OSM" },
    ],
    indicatorCells,
  };

  const sumStr = JSON.stringify(summary, null, 2);
  fs.writeFileSync(path.join(OUT_WEB_DIR, "bathy_summary.json"), sumStr, "utf8");
  fs.writeFileSync(path.join(OUT_PROC_DIR, "batimetri_losari_ringkasan.json"), sumStr, "utf8");
  console.log(`  -> bathy_summary.json: ${(sumStr.length / 1024).toFixed(1)} KB (${indicatorCells.length} sel indikator nyata)`);
  console.log("[batimetri] SELESAI!");
}

main();
