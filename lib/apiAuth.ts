import { NextResponse, type NextRequest } from "next/server";
import { sql } from "@/lib/db";
import { resolveApiKey, type KeyScope } from "@/lib/apiKeys";
import { secretEquals } from "@/lib/auth";

/** Who is calling: the workspace, the key and what the key may do. */
export type Agent = { ws: number; keyId: number | null; name: string; scope: KeyScope };

export function bearer(req: NextRequest): string {
  const header = req.headers.get("authorization") ?? "";
  return header.startsWith("Bearer ") ? header.slice(7).trim() : "";
}

/**
 * Finds the agent for a request.
 * Accepts a workspace API key (made on the Profile page). The old LEADS_API_TOKEN still works
 * and maps to the first workspace, so existing agents keep running.
 */
export async function agentForToken(token: string): Promise<Agent | null> {
  if (!token) return null;
  const key = await resolveApiKey(token);
  if (key) return { ws: key.workspaceId, keyId: key.keyId, name: key.name, scope: key.scope };
  const legacy = process.env.LEADS_API_TOKEN;
  if (legacy && legacy.length >= 20 && secretEquals(token, legacy)) {
    const rows = await sql<{ id: number }>(`SELECT MIN(id) AS id FROM workspaces`);
    return rows[0]?.id ? { ws: rows[0].id, keyId: null, name: "Leads API token", scope: "write" } : null;
  }
  return null;
}

/** Records one change an agent made. A failure here never stops the change itself. */
export async function logActivity(
  agent: Agent,
  action: string,
  summary: string,
  entity?: { type: "lead" | "deal" | "contact"; id: number }
): Promise<void> {
  try {
    await sql(
      `INSERT INTO agent_activity (workspace_id, api_key_id, agent_name, action, entity_type, entity_id, summary)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [agent.ws, agent.keyId, agent.name, action, entity?.type ?? null, entity?.id ?? null, summary.slice(0, 500)]
    );
  } catch (e) {
    console.error("Could not log agent activity", e);
  }
}

/**
 * Checks the bearer token for agent-facing API routes. Returns the agent, or a response to send back.
 * Pass write: true for routes that change data, so read-only keys are refused.
 */
export async function authorize(
  req: NextRequest,
  opts: { write?: boolean } = {}
): Promise<{ ws: number; agent: Agent } | { denied: NextResponse }> {
  const agent = await agentForToken(bearer(req));
  if (!agent) return { denied: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  if (opts.write && agent.scope !== "write") {
    return { denied: NextResponse.json({ error: "This API key is read-only." }, { status: 403 }) };
  }
  return { ws: agent.ws, agent };
}
