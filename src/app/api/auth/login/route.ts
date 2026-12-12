import { NextRequest } from "next/server";
import { handleAdminLoginPost } from "@/lib/admin-auth";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  return handleAdminLoginPost(req);
}
