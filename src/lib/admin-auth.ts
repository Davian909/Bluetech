import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

export const ADMIN_COOKIE_NAME = "bluetech_admin_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 8; // 8 jam

const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 } as const;
const MAX_LOGIN_BODY_BYTES = 4096;

/* Pembatas percobaan login in-memory (brute-force dasar).
   CATATAN SERVERLESS: di Vercel, memori tiap instance terpisah dan dapat reset
   saat cold start; pembatas ini tetap berguna memperlambat serangan dalam satu instance
   hangat, bersamaan dengan jeda respons 350 ms saat gagal. */
const LOGIN_WINDOW_MS = 15 * 60 * 1000; // 15 menit
const LOGIN_MAX_FAILS = 5;
const loginFailures = new Map<string, { count: number; resetAt: number }>();

const loginSchema = z.object({
  username: z.string().trim().min(1, "Nama pengguna wajib diisi.").max(64, "Nama pengguna terlalu panjang."),
  password: z.string().min(1, "Kata sandi wajib diisi.").max(128, "Kata sandi terlalu panjang."),
});

function sha256Buf(value: string): Buffer {
  return crypto.createHash("sha256").update(value, "utf8").digest();
}

export function safeEqual(a: string, b: string): boolean {
  return crypto.timingSafeEqual(sha256Buf(a), sha256Buf(b));
}

export function getClientIp(req: NextRequest): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.headers.get("x-real-ip")?.trim() || "local";
}

function checkLoginRateLimit(ip: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = loginFailures.get(ip);
  if (!entry) return { allowed: true, retryAfterSec: 0 };
  if (now >= entry.resetAt) {
    loginFailures.delete(ip);
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= LOGIN_MAX_FAILS) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }
  return { allowed: true, retryAfterSec: 0 };
}

function recordLoginFailure(ip: string): void {
  const now = Date.now();
  const entry = loginFailures.get(ip);
  if (!entry || now >= entry.resetAt) {
    loginFailures.set(ip, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
  } else {
    entry.count += 1;
  }
  // Jaga ukuran Map agar tidak membengkak
  if (loginFailures.size > 1000) {
    for (const [k, v] of loginFailures) {
      if (now >= v.resetAt) loginFailures.delete(k);
    }
  }
}

function clearLoginFailures(ip: string): void {
  loginFailures.delete(ip);
}

/** Menghasilkan hash sandi scrypt dalam format scrypt$<saltHex>$<hashHex>. */
export function hashAdminPassword(password: string): string {
  const saltHex = crypto.randomBytes(16).toString("hex");
  const hashHex = crypto
    .scryptSync(password, saltHex, 64, SCRYPT_PARAMS)
    .toString("hex");
  return `scrypt$${saltHex}$${hashHex}`;
}

/** Memverifikasi sandi terhadap ADMIN_PASSWORD_HASH (scrypt + timingSafeEqual). */
export function verifyAdminPasswordHash(password: string, storedHash: string): boolean {
  const parts = storedHash.trim().split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, saltHex, hashHex] = parts;
  if (!/^[0-9a-f]{16,128}$/i.test(saltHex) || !/^[0-9a-f]{128}$/i.test(hashHex)) {
    return false;
  }
  try {
    const expected = Buffer.from(hashHex, "hex");
    const derived = crypto.scryptSync(password, saltHex, 64, SCRYPT_PARAMS);
    if (expected.length !== derived.length) return false;
    return crypto.timingSafeEqual(expected, derived);
  } catch {
    return false;
  }
}

export function getAdminAuthConfig() {
  const username = process.env.ADMIN_USERNAME?.trim() || "";
  const passwordHash = process.env.ADMIN_PASSWORD_HASH?.trim() || "";
  const authSecret = process.env.AUTH_SECRET?.trim() || "";
  const configured = Boolean(
    username &&
      passwordHash.startsWith("scrypt$") &&
      authSecret.length >= 16,
  );
  return { username, passwordHash, authSecret, configured };
}

/** Membuat token sesi bertanda tangan HMAC-SHA256 dengan waktu kedaluwarsa. */
export function createAdminSessionToken(
  username: string,
  authSecret: string,
  ttlSeconds: number = SESSION_TTL_SECONDS,
): string {
  const payload = {
    u: username,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", authSecret).update(encodedPayload).digest("hex");
  return `${encodedPayload}.${sig}`;
}

/** Memverifikasi token sesi (HMAC-SHA256, masa berlaku, dan kesesuaian username). */
export function verifyAdminSessionToken(
  token: string,
  expectedUsername: string,
  authSecret: string,
): boolean {
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0 || dotIdx !== token.lastIndexOf(".")) return false;
  const encodedPayload = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  if (!/^[0-9a-f]{64}$/i.test(providedSig)) return false;

  const expectedSig = crypto
    .createHmac("sha256", authSecret)
    .update(encodedPayload)
    .digest("hex");
  const sigMatch = crypto.timingSafeEqual(
    Buffer.from(providedSig, "hex"),
    Buffer.from(expectedSig, "hex"),
  );
  if (!sigMatch) return false;

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8"),
    ) as { u?: unknown; exp?: unknown };
    if (typeof parsed.u !== "string" || typeof parsed.exp !== "number") return false;
    if (parsed.exp <= Math.floor(Date.now() / 1000)) return false;
    return safeEqual(parsed.u.toLowerCase(), expectedUsername.toLowerCase());
  } catch {
    return false;
  }
}

export function isAdminRequest(req: NextRequest): boolean {
  const { username, authSecret, configured } = getAdminAuthConfig();
  if (!configured) return false;
  const token = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  if (!token) return false;
  return verifyAdminSessionToken(token, username, authSecret);
}

export function requireAdmin(req: NextRequest): NextResponse | null {
  if (!isAdminRequest(req)) {
    return NextResponse.json(
      { error: "Akses ditolak. Silakan login sebagai Admin terlebih dahulu." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }
  return null;
}

export function handleAdminSessionGet(req: NextRequest): NextResponse {
  const { username, configured } = getAdminAuthConfig();
  const authenticated = isAdminRequest(req);
  return NextResponse.json(
    {
      authenticated,
      username: authenticated ? username : null,
      configured,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export function handleAdminLogoutPost(): NextResponse {
  const res = NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } },
  );
  res.cookies.set(ADMIN_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return res;
}

export async function handleAdminLoginPost(req: NextRequest): Promise<NextResponse> {
  const ip = getClientIp(req);
  const rl = checkLoginRateLimit(ip);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: `Terlalu banyak percobaan login gagal. Coba lagi dalam ${Math.ceil(rl.retryAfterSec / 60)} menit.`,
      },
      {
        status: 429,
        headers: {
          "Cache-Control": "no-store",
          "Retry-After": String(rl.retryAfterSec),
        },
      },
    );
  }

  const { username: envUser, passwordHash, authSecret, configured } = getAdminAuthConfig();
  if (!configured) {
    return NextResponse.json(
      {
        error:
          "Konfigurasi autentikasi admin belum lengkap di server (ADMIN_USERNAME, ADMIN_PASSWORD_HASH, AUTH_SECRET).",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const rawBody = await req.text();
    if (Buffer.byteLength(rawBody, "utf8") > MAX_LOGIN_BODY_BYTES) {
      return NextResponse.json(
        { error: "Ukuran permintaan login melebihi batas." },
        { status: 413, headers: { "Cache-Control": "no-store" } },
      );
    }

    const parsedJson = JSON.parse(rawBody);
    const parsed = loginSchema.safeParse(parsedJson);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? "Nama pengguna dan kata sandi wajib diisi.";
      return NextResponse.json(
        { error: msg },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }

    const { username: inputUser, password: inputPass } = parsed.data;
    const userMatch = safeEqual(inputUser.toLowerCase(), envUser.toLowerCase());
    const passMatch = verifyAdminPasswordHash(inputPass, passwordHash);

    if (!userMatch || !passMatch) {
      recordLoginFailure(ip);
      await new Promise((resolve) => setTimeout(resolve, 350));
      return NextResponse.json(
        { error: "Nama pengguna atau kata sandi salah. Periksa kembali lalu coba lagi." },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }

    clearLoginFailures(ip);
    const token = createAdminSessionToken(envUser, authSecret, SESSION_TTL_SECONDS);
    const res = NextResponse.json(
      { ok: true, username: envUser },
      { headers: { "Cache-Control": "no-store" } },
    );
    res.cookies.set(ADMIN_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_TTL_SECONDS,
    });
    return res;
  } catch {
    return NextResponse.json(
      { error: "Permintaan login tidak valid." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
}
