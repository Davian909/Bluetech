#!/usr/bin/env node
/**
 * Skrip Lokal Pembuat Hash Sandi Admin & Kunci Sesi (AUTH_SECRET) — Bluetech
 *
 * Cara pakai:
 *   node scripts/buat-hash-sandi.mjs
 *   node scripts/buat-hash-sandi.mjs --secret-only
 *
 * Keamanan:
 * - Sandi diketik langsung secara interaktif (tersembunyi di terminal), TIDAK lewat argumen CLI
 *   agar tidak terekam di riwayat shell (PowerShell/Bash history).
 * - Tidak menyimpan sandi atau hash ke file mana pun secara otomatis.
 * - Salin keluaran ke file `.env` lokal (diabaikan Git) dan ke Vercel Project Settings -> Environment Variables.
 */

import crypto from "node:crypto";
import readline from "node:readline";

const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 };

function generateAuthSecret() {
  return crypto.randomBytes(32).toString("hex");
}

function hashPasswordScrypt(password) {
  const saltHex = crypto.randomBytes(16).toString("hex");
  const hashHex = crypto
    .scryptSync(password, saltHex, 64, SCRYPT_PARAMS)
    .toString("hex");
  return `scrypt$${saltHex}$${hashHex}`;
}

function promptHidden(question) {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY) {
      // Fallback bila dijalankan tanpa TTY interaktif (tetap tidak membaca argv)
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
      rl.question(question, (ans) => {
        rl.close();
        resolve(ans);
      });
      return;
    }

    process.stdout.write(question);
    const stdin = process.stdin;
    const prevRaw = stdin.isRaw;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");

    let value = "";
    const cleanup = () => {
      stdin.removeListener("data", onData);
      stdin.setRawMode(Boolean(prevRaw));
      stdin.pause();
    };

    const onData = (ch) => {
      if (ch === "\u0003") {
        // Ctrl+C
        cleanup();
        process.stdout.write("\nDibatalkan.\n");
        reject(new Error("ABORTED"));
        return;
      }
      if (ch === "\r" || ch === "\n") {
        cleanup();
        process.stdout.write("\n");
        resolve(value);
        return;
      }
      if (ch === "\u007f" || ch === "\b") {
        if (value.length > 0) {
          value = value.slice(0, -1);
          process.stdout.write("\b \b");
        }
        return;
      }
      value += ch;
      process.stdout.write("*");
    };

    stdin.on("data", onData);
  });
}

async function main() {
  const secretOnly = process.argv.includes("--secret-only");

  if (secretOnly) {
    const secret = generateAuthSecret();
    console.log("\n=== KUNCI SESI BARU (AUTH_SECRET) ===");
    console.log(`AUTH_SECRET="${secret}"`);
    console.log("\nSalin nilai di atas ke .env lokal dan Vercel -> Environment Variables.");
    console.log("Jangan bagikan atau commit nilai ini ke Git!\n");
    return;
  }

  console.log("================================================================");
  console.log(" BLUETECH — Pembuat Hash Kata Sandi Admin (scrypt) & AUTH_SECRET");
  console.log("================================================================");
  console.log("Sandi tidak akan ditampilkan dan tidak disimpan ke file apa pun.\n");

  const pass1 = await promptHidden("Masukkan kata sandi Admin BARU (min. 10 karakter): ");
  if (pass1.length < 10) {
    console.error("\n[GAGAL] Kata sandi minimal 10 karakter agar aman di internet publik.");
    process.exit(1);
  }
  const pass2 = await promptHidden("Ulangi kata sandi Admin BARU: ");
  if (pass1 !== pass2) {
    console.error("\n[GAGAL] Konfirmasi kata sandi tidak cocok. Jalankan ulang skrip ini.");
    process.exit(1);
  }

  const passwordHash = hashPasswordScrypt(pass1);
  const authSecret = generateAuthSecret();

  console.log("\n=== BERHASIL — SALIN KE .env LOKAL & VERCEL ENVIRONMENT VARIABLES ===");
  console.log(`ADMIN_PASSWORD_HASH="${passwordHash}"`);
  console.log(`AUTH_SECRET="${authSecret}"`);
  console.log("=====================================================================");
  console.log("Catatan keamanan:");
  console.log("1. Jangan pernah menulis nilai ini ke kode, chat, atau commit Git.");
  console.log("2. Di Vercel: Project Settings -> Environment Variables -> tambahkan");
  console.log("   ADMIN_USERNAME, ADMIN_PASSWORD_HASH, AUTH_SECRET, dan DATABASE_URL.");
  console.log("3. Setelah disimpan di Vercel, lakukan Redeploy agar aktif.\n");
}

main().catch((err) => {
  if (err?.message !== "ABORTED") {
    console.error("Gagal membuat hash sandi:", err?.message || err);
    process.exit(1);
  }
});
