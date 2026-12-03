#!/usr/bin/env node
/**
 * Bluetech — Skrip Pemotong & Optimasi Logo Mitra INDONAV (Node.js murni)
 * ----------------------------------------------------------------------
 * Membaca master transparan resolusi tinggi:
 *   public/images/logo/logo_indonav_hitam.png (TIDAK diubah/ditimpa)
 *
 * Menghasilkan 2 salinan siap-web (< 25 KB, latar 100% transparan, tanpa margin berlebih):
 *   - public/images/logo/logo_indonav_hitam_trim.png  (untuk Mode Terang)
 *   - public/images/logo/logo_indonav_putih_trim.png  (untuk Hero Biru Laut & Mode Gelap)
 *
 * Cara menjalankan ulang:
 *   NODE_OPTIONS=--max-old-space-size=4096 node scripts/prepare_partner_logos.mjs
 */

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const ROOT = process.cwd();
const LOGO_DIR = path.join(ROOT, "public", "images", "logo");
const SRC_PATH = path.join(LOGO_DIR, "logo_indonav_hitam.png");
const OUT_DARK = path.join(LOGO_DIR, "logo_indonav_hitam_trim.png");
const OUT_LIGHT = path.join(LOGO_DIR, "logo_indonav_putih_trim.png");

/* ---------- PNG Decoder (8-bit RGBA, all 5 PNG scanline filters) ---------- */

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePngRgba(filePath) {
  const buf = fs.readFileSync(filePath);
  let pos = 8;
  let w = 0;
  let h = 0;
  const idats = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString("ascii", pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === "IHDR") {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      const bitDepth = data[8];
      const colorType = data[9];
      if (bitDepth !== 8 || colorType !== 6) {
        throw new Error(`Format PNG harus 8-bit RGBA, ditemukan bitDepth=${bitDepth} colorType=${colorType}`);
      }
    } else if (type === "IDAT") {
      idats.push(data);
    }
    pos += 12 + len;
  }

  const raw = zlib.inflateSync(Buffer.concat(idats));
  const bpp = 4;
  const stride = w * bpp;
  const rgba = Buffer.alloc(w * h * bpp);

  for (let y = 0; y < h; y++) {
    const srcOff = y * (stride + 1);
    const dstOff = y * stride;
    const filter = raw[srcOff];
    for (let x = 0; x < stride; x++) {
      const val = raw[srcOff + 1 + x];
      const a = x >= bpp ? rgba[dstOff + x - bpp] : 0;
      const b = y > 0 ? rgba[dstOff - stride + x] : 0;
      const c = y > 0 && x >= bpp ? rgba[dstOff - stride + x - bpp] : 0;
      let out = val;
      if (filter === 1) out = (val + a) & 0xff;
      else if (filter === 2) out = (val + b) & 0xff;
      else if (filter === 3) out = (val + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) out = (val + paeth(a, b, c)) & 0xff;
      rgba[dstOff + x] = out;
    }
  }
  return { w, h, rgba };
}

/* ---------- PNG Encoder ---------- */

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

/* ---------- Trim + Area-Average Downsample ---------- */

function main() {
  console.log("[logo] Membaca master transparan:", SRC_PATH);
  const { w, h, rgba } = decodePngRgba(SRC_PATH);

  let minX = w;
  let maxX = -1;
  let minY = h;
  let maxY = -1;

  for (let y = 0; y < h; y++) {
    const rowOff = y * w * 4;
    for (let x = 0; x < w; x++) {
      const a = rgba[rowOff + x * 4 + 3];
      if (a > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  // Tambahkan sedikit padding halus (~1,5% tinggi) agar ujung huruf tidak terpotong
  const cropW0 = maxX - minX + 1;
  const cropH0 = maxY - minY + 1;
  const pad = Math.round(cropH0 * 0.04);
  const x0 = Math.max(0, minX - pad);
  const y0 = Math.max(0, minY - pad);
  const x1 = Math.min(w - 1, maxX + pad);
  const y1 = Math.min(h - 1, maxY + pad);
  const cw = x1 - x0 + 1;
  const ch = y1 - y0 + 1;
  console.log(`[logo] BBox konten: ${cw}x${ch} (dari ${w}x${h})`);

  // Target lebar web retina-ready: 640 px (tinggi proporsional)
  const outW = 640;
  const outH = Math.max(1, Math.round((ch / cw) * outW));
  const darkOut = Buffer.alloc(outW * outH * 4);
  const lightOut = Buffer.alloc(outW * outH * 4);

  const scaleX = cw / outW;
  const scaleY = ch / outH;

  for (let oy = 0; oy < outH; oy++) {
    const sy0 = Math.floor(y0 + oy * scaleY);
    const sy1 = Math.min(y1 + 1, Math.ceil(y0 + (oy + 1) * scaleY));
    for (let ox = 0; ox < outW; ox++) {
      const sx0 = Math.floor(x0 + ox * scaleX);
      const sx1 = Math.min(x1 + 1, Math.ceil(x0 + (ox + 1) * scaleX));

      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let sumA = 0;
      let cnt = 0;

      for (let sy = sy0; sy < sy1; sy++) {
        const ro = sy * w * 4;
        for (let sx = sx0; sx < sx1; sx++) {
          const p = ro + sx * 4;
          const a = rgba[p + 3];
          sumR += rgba[p] * a;
          sumG += rgba[p + 1] * a;
          sumB += rgba[p + 2] * a;
          sumA += a;
          cnt++;
        }
      }

      const avgA = cnt > 0 ? Math.round(sumA / cnt) : 0;
      const op = (oy * outW + ox) * 4;
      if (avgA === 0) continue;

      const r = Math.min(255, Math.round(sumR / sumA));
      const g = Math.min(255, Math.round(sumG / sumA));
      const b = Math.min(255, Math.round(sumB / sumA));

      // Versi hitam (untuk mode terang) — warna asli 100%
      darkOut[op] = r;
      darkOut[op + 1] = g;
      darkOut[op + 2] = b;
      darkOut[op + 3] = avgA;

      // Versi putih (untuk hero biru laut & mode gelap):
      // Pertahankan ikon pin oranye (r jauh lebih tinggi dari b), ubah huruf gelap menjadi putih bersih
      const chroma = Math.max(r, g, b) - Math.min(r, g, b);
      if (r - b > 35 && chroma > 35) {
        lightOut[op] = r;
        lightOut[op + 1] = g;
        lightOut[op + 2] = b;
        lightOut[op + 3] = avgA;
      } else {
        // Huruf netral gelap -> putih bersih (#ffffff)
        lightOut[op] = 255;
        lightOut[op + 1] = 255;
        lightOut[op + 2] = 255;
        lightOut[op + 3] = avgA;
      }
    }
  }

  const darkPng = encodePngRgba(outW, outH, darkOut);
  const lightPng = encodePngRgba(outW, outH, lightOut);
  fs.writeFileSync(OUT_DARK, darkPng);
  fs.writeFileSync(OUT_LIGHT, lightPng);

  console.log(`[logo] Selesai! Dimensi: ${outW}x${outH} px`);
  console.log(`  -> ${path.relative(ROOT, OUT_DARK)} (${(darkPng.length / 1024).toFixed(1)} KB)`);
  console.log(`  -> ${path.relative(ROOT, OUT_LIGHT)} (${(lightPng.length / 1024).toFixed(1)} KB)`);
}

main();
