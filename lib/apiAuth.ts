import { NextResponse, type NextRequest } from "next/server";
import { safeEqual } from "@/lib/session";

/** Checks the bearer token for agent-facing API routes. Returns a response to send back if denied. */
export function authorize(req: NextRequest): NextResponse | null {
  const configured = process.env.LEADS_API_TOKEN;
  if (!configured || configured.length < 20) {
    return NextResponse.json({ error: "API is disabled. Set LEADS_API_TOKEN (20+ characters)." }, { status: 503 });
  }
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token || !safeEqual(token, configured)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return null;
}
