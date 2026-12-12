import { NextRequest } from "next/server";
import { handleAdminSessionGet } from "@/lib/admin-auth";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  return handleAdminSessionGet(req);
}
