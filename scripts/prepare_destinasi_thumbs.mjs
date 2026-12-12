#!/usr/bin/env node
/**
 * Bluetech — Skrip Pembuat Thumbnail Foto Destinasi Wisata (menggunakan sharp yang sudah terpasang)
 * -----------------------------------------------------------------------------------------------
 * Membaca foto asli dari public/images/destinasi/*.jpg (TIDAK diubah/ditimpa)
 * dan menghasilkan thumbnail lebar ~480 px (target <= 60 KB) ke:
 *   public/images/destinasi/thumb/<nama_sama>.jpg
 *
 * Cara menjalankan ulang:
 *   NODE_OPTIONS=--max-old-space-size=4096 node scripts/prepare_destinasi_thumbs.mjs
 */

import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, "public", "images", "destinasi");
const OUT_DIR = path.join(SRC_DIR, "thumb");

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const files = fs
    .readdirSync(SRC_DIR)
    .filter((f) => /\.(jpe?g|png|webp)$/i.test(f))
    .sort();

  let totalBytes = 0;
  for (const file of files) {
    const srcPath = path.join(SRC_DIR, file);
    const outName = file.replace(/\.(png|webp)$/i, ".jpg");
    const outPath = path.join(OUT_DIR, outName);

    // Crop rapi 480x300 (16:10) agar konsisten di kartu hover termasuk foto potret Tugu Ikan Mas
    await sharp(srcPath)
      .rotate()
      .resize({
        width: 480,
        height: 300,
        fit: "cover",
        position: "centre",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 76, progressive: true, mozjpeg: true })
      .toFile(outPath);

    const st = fs.statSync(outPath);
    totalBytes += st.size;
    console.log(`  -> thumb/${outName}: ${(st.size / 1024).toFixed(1)} KB`);
  }
  console.log(`[thumb] Selesai: ${files.length} thumbnail, total ${(totalBytes / 1024).toFixed(1)} KB`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
