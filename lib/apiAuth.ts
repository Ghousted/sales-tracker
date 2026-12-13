import { NextResponse, type NextRequest } from "next/server";
import { sql } from "@/lib/db";
import { resolveApiKey } from "@/lib/apiKeys";
import { secretEquals } from "@/lib/auth";

export function bearer(req: NextRequest): string {
  const header = req.headers.get("authorization") ?? "";
  return header.startsWith("Bearer ") ? header.slice(7).trim() : "";
}

/**
 * Finds the workspace for an agent request.
 * Accepts a workspace API key (made on the Profile page). The old LEADS_API_TOKEN still works
 * and maps to the first workspace, so existing agents keep running.
 */
export async function workspaceForToken(token: string): Promise<number | null> {
  if (!token) return null;
  const key = await resolveApiKey(token);
  if (key) return key.workspaceId;
  const legacy = process.env.LEADS_API_TOKEN;
  if (legacy && legacy.length >= 20 && secretEquals(token, legacy)) {
    const rows = await sql<{ id: number }>(`SELECT MIN(id) AS id FROM workspaces`);
    return rows[0]?.id ?? null;
  }
  return null;
}

/** Checks the bearer token for agent-facing API routes. Returns the workspace id, or a response to send back. */
export async function authorize(req: NextRequest): Promise<{ ws: number } | { denied: NextResponse }> {
  const ws = await workspaceForToken(bearer(req));
  if (ws === null) return { denied: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  return { ws };
}
