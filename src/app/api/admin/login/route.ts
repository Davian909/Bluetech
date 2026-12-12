import { NextRequest } from "next/server";
import {
  handleAdminLoginPost,
  handleAdminLogoutPost,
  handleAdminSessionGet,
} from "@/lib/admin-auth";

export const runtime = "nodejs";

/** Endpoint kompatibilitas lama — mendelegasikan penuh ke mekanisme auth hardened (/api/auth/*). */
export async function GET(req: NextRequest) {
  return handleAdminSessionGet(req);
}

export async function POST(req: NextRequest) {
  return handleAdminLoginPost(req);
}

export async function DELETE() {
  return handleAdminLogoutPost();
}
