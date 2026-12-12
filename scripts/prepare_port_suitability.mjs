#!/usr/bin/env node
/**
 * Bluetech — Skrip Pra-Proses Kesesuaian Perairan untuk Pelabuhan (Node.js murni)
 * -------------------------------------------------------------------------------
 * Membaca (READ-ONLY):
 *   - data/raw/batimetri/DEM_Apache_Makassar.tif (BigTIFF 0,1 m UTM 50S -> EPSG:4326)
 *
 * Menghasilkan aset ringan (< 100 KB) di public/data/batimetri/:
 *   - suitability_ukc10.png  (overlay zona kesesuaian UKC 10% Optimistis)
 *   - suitability_ukc15.png  (overlay zona kesesuaian UKC 15% Standar)
 *   - suitability_ukc20.png  (overlay zona kesesuaian UKC 20% Konservatif)
 *   - suitability_grid.json  (grid query klik ~3 m + statistik luas per skenario UKC)
 * Serta salinan ringkasan di data/processed/kesesuaian_pelabuhan_losari.json.
 *
 * Cara menjalankan ulang:
 *   NODE_OPTIONS=--max-old-space-size=4096 node scripts/prepare_port_suitability.mjs
 */

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const ROOT = process.cwd();
const TIFF_PATH = path.join(ROOT, "data", "raw", "batimetri", "DEM_Apache_Makassar.tif");
const OUT_WEB_DIR = path.join(ROOT, "public", "data", "batimetri");
const OUT_PROC_DIR = path.join(ROOT, "data", "processed");

// Selaras 100% dengan src/lib/kesesuaian-pelabuhan.ts
const UKC_LIST = [10, 15, 20];
const CLASSES = [
  { id: "kering", minDraft: null, rgba: [203, 213, 225, 218] },
  { id: "sangat_dangkal", minDraft: 0, rgba: [252, 165, 165, 224] },
  { id: "dangkal", minDraft: 1.0, rgba: [252, 211, 77, 224] },
  { id: "sedang", minDraft: 2.0, rgba: [96, 165, 250, 228] },
  { id: "cukup_dalam", minDraft: 3.0, rgba: [16, 185, 129, 232] },
];

function classifyIndex(depthPos, ukcPct) {
  if (depthPos <= 0) return 0;
  const f = 1 + ukcPct / 100;
  if (depthPos >= 3.0 * f) return 4;
  if (depthPos >= 2.0 * f) return 3;
  if (depthPos >= 1.0 * f) return 2;
  return 1;
}

/* ==================== Proyeksi UTM 50S <-> WGS 84 ==================== */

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

/* ==================== PNG Encoder ==================== */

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
function encodePngRgba(w, h, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, pngChunk("IHDR", ihdr), pngChunk("IDAT", idat), pngChunk("IEND", Buffer.alloc(0))]);
}

/* ==================== Pembaca BigTIFF (Streaming Tile) ==================== */

function openBigTiff(filePath) {
  const fd = fs.openSync(filePath, "r");
  const hdr = Buffer.alloc(16);
  fs.readSync(fd, hdr, 0, 16, 0);
  const le = hdr.toString("ascii", 0, 2) === "II";
  const r16 = (b, o) => (le ? b.readUInt16LE(o) : b.readUInt16BE(o));
  const r32 = (b, o) => (le ? b.readUInt32LE(o) : b.readUInt32BE(o));
  const r64u = (b, o) => Number(le ? b.readBigUInt64LE(o) : b.readBigUInt64BE(o));
  const r64f = (b, o) => (le ? b.readDoubleLE(o) : b.readDoubleBE(o));

  const isBig = r16(hdr, 2) === 43;
  const ifdOff = isBig ? r64u(hdr, 8) : r32(hdr, 4);
  const bCnt = Buffer.alloc(isBig ? 8 : 2);
  fs.readSync(fd, bCnt, 0, bCnt.length, ifdOff);
  const numEntries = isBig ? r64u(bCnt, 0) : r16(bCnt, 0);
  const entrySize = isBig ? 20 : 12;
  const ebuf = Buffer.alloc(numEntries * entrySize);
  fs.readSync(fd, ebuf, 0, ebuf.length, ifdOff + bCnt.length);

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
  const compression = tags[259];
  const tileW = tags[322];
  const tileH = tags[323];
  const ps = tags[33550];
  const tp = tags[33922];
  const x0 = tp[3] - tp[0] * ps[0];
  const y0 = tp[4] + tp[1] * ps[1];
  const offsets = Array.isArray(tags[324]) ? tags[324] : [tags[324]];
  const counts = Array.isArray(tags[325]) ? tags[325] : [tags[325]];
  const tilesAcross = Math.ceil(width / tileW);
  const nodata = tags[42113] !== undefined ? Number(tags[42113]) : null;
  const cache = new Map();

  function sampleWorld(x, y) {
    const col = Math.floor((x - x0) / ps[0]);
    const row = Math.floor((y0 - y) / ps[1]);
    if (col < 0 || col >= width || row < 0 || row >= height) return NaN;
    const tc = Math.floor(col / tileW);
    const tr = Math.floor(row / tileH);
    const idxTile = tr * tilesAcross + tc;
    let buf = cache.get(idxTile);
    if (!buf) {
      const len = counts[idxTile];
      if (!len) return NaN;
      buf = Buffer.alloc(len);
      fs.readSync(fd, buf, 0, len, offsets[idxTile]);
      if (compression === 8 || compression === 32946) buf = zlib.inflateSync(buf);
      if (cache.size > 64) cache.clear();
      cache.set(idxTile, buf);
    }
    const idx = (row - tr * tileH) * tileW + (col - tc * tileW);
    const v = le ? buf.readFloatLE(idx * 4) : buf.readFloatBE(idx * 4);
    if (!Number.isFinite(v)) return NaN;
    if (nodata !== null && v === nodata) return NaN;
    return v;
  }

  return {
    extent: { xmin: x0, xmax: x0 + width * ps[0], ymin: y0 - height * ps[1], ymax: y0 },
    sampleWorld,
    close: () => fs.closeSync(fd),
  };
}

function main() {
  fs.mkdirSync(OUT_WEB_DIR, { recursive: true });
  fs.mkdirSync(OUT_PROC_DIR, { recursive: true });

  console.log("[pelabuhan] Membaca BigTIFF DEM_Apache_Makassar.tif...");
  const dem = openBigTiff(TIFF_PATH);
  const sw = utm50sToWgs84(dem.extent.xmin, dem.extent.ymin);
  const ne = utm50sToWgs84(dem.extent.xmax, dem.extent.ymax);
  const minLon = +sw.lon.toFixed(6);
  const maxLon = +ne.lon.toFixed(6);
  const minLat = +sw.lat.toFixed(6);
  const maxLat = +ne.lat.toFixed(6);

  // 1) Bangun grid 1 m (366 x 360) untuk 3 PNG overlay + statistik luas akurat
  const w = 366;
  const h = 360;
  const depth1m = new Float32Array(w * h);
  depth1m.fill(NaN);
  let validPx = 0;

  for (let y = 0; y < h; y++) {
    const lat = maxLat - ((y + 0.5) / h) * (maxLat - minLat);
    for (let x = 0; x < w; x++) {
      const lon = minLon + ((x + 0.5) / w) * (maxLon - minLon);
      const { easting, northing } = wgs84ToUtm50s(lat, lon);
      const elev = dem.sampleWorld(easting, northing);
      if (!Number.isFinite(elev)) continue;
      depth1m[y * w + x] = -elev; // kedalaman positif LLWS
      validPx++;
    }
  }
  dem.close();

  const pxAreaHa = (365.4 / w) * (360.0 / h) / 10000;
  const totalValidAreaHa = +(validPx * pxAreaHa).toFixed(2);
  const scenarios = {};

  for (const ukcPct of UKC_LIST) {
    const rgba = Buffer.alloc(w * h * 4);
    const counts = new Array(CLASSES.length).fill(0);
    for (let i = 0; i < w * h; i++) {
      const d = depth1m[i];
      if (!Number.isFinite(d)) continue;
      const ci = classifyIndex(d, ukcPct);
      counts[ci]++;
      const p = i * 4;
      const c = CLASSES[ci].rgba;
      rgba[p] = c[0];
      rgba[p + 1] = c[1];
      rgba[p + 2] = c[2];
      rgba[p + 3] = c[3];
    }
    const png = encodePngRgba(w, h, rgba);
    const fileName = `suitability_ukc${ukcPct}.png`;
    fs.writeFileSync(path.join(OUT_WEB_DIR, fileName), png);
    console.log(`  -> ${fileName}: ${(png.length / 1024).toFixed(1)} KB`);

    scenarios[String(ukcPct)] = {
      ukcPct,
      overlayUrl: `/data/batimetri/${fileName}`,
      classes: CLASSES.map((cls, ci) => ({
        id: cls.id,
        pixels1m: counts[ci],
        areaHa: +(counts[ci] * pxAreaHa).toFixed(2),
        pct: +((counts[ci] / Math.max(1, validPx)) * 100).toFixed(1),
      })),
    };
  }

  // 2) Bangun grid query klik ringan ~3 m (122 x 120) untuk browser
  const gw = 122;
  const gh = 120;
  const depths = new Array(gw * gh).fill(null);
  for (let gy = 0; gy < gh; gy++) {
    const y0 = Math.floor((gy / gh) * h);
    const y1 = Math.floor(((gy + 1) / gh) * h);
    for (let gx = 0; gx < gw; gx++) {
      const x0 = Math.floor((gx / gw) * w);
      const x1 = Math.floor(((gx + 1) / gw) * w);
      let sum = 0;
      let cnt = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const v = depth1m[y * w + x];
          if (Number.isFinite(v)) {
            sum += v;
            cnt++;
          }
        }
      }
      if (cnt > 0) depths[gy * gw + gx] = +(sum / cnt).toFixed(2);
    }
  }

  const payload = {
    generatedAt: new Date().toISOString(),
    datum: "LLWS",
    datumFull: "Lowest Low Water Spring (LLWS)",
    disclaimer:
      "Kesesuaian awal berdasarkan kedalaman; bukan untuk navigasi dan bukan pengganti kajian teknis (lebar alur, gelombang, arus, sedimentasi, olah gerak kapal)",
    bounds: [
      [minLat, minLon],
      [maxLat, maxLon],
    ],
    gridWidth: gw,
    gridHeight: gh,
    cellSizeM: 3,
    totalValidAreaHa,
    depths,
    scenarios,
  };

  const jsonStr = JSON.stringify(payload);
  fs.writeFileSync(path.join(OUT_WEB_DIR, "suitability_grid.json"), jsonStr, "utf8");

  // Salinan ringkasan olahan ke data/processed/ (tanpa array grid mentah agar mudah dibaca)
  const procSummary = {
    ...payload,
    depths: undefined,
  };
  fs.writeFileSync(
    path.join(OUT_PROC_DIR, "kesesuaian_pelabuhan_losari.json"),
    JSON.stringify(procSummary, null, 2),
    "utf8",
  );
  console.log(`  -> suitability_grid.json: ${(jsonStr.length / 1024).toFixed(1)} KB (${gw}x${gh}, luas valid ${totalValidAreaHa} Ha)`);
  console.log("[pelabuhan] SELESAI!");
}

main();
