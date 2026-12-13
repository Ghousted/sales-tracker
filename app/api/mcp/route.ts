import { NextResponse, type NextRequest } from "next/server";
import { agentForToken, bearer, type Agent } from "@/lib/apiAuth";
import { getPrompt, INSTRUCTIONS, PROMPTS, ToolError, TOOLS } from "@/lib/mcp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/*
 * A stateless MCP server over Streamable HTTP. Each POST holds one JSON-RPC message (or a batch)
 * and gets a JSON response. The API key in the Authorization header picks the workspace.
 */

const SUPPORTED = ["2025-06-18", "2025-03-26", "2024-11-05"];

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };

const ok = (id: Rpc["id"], result: unknown) => ({ jsonrpc: "2.0", id, result });
const fail = (id: Rpc["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

async function handle(agent: Agent, msg: Rpc) {
  const ws = agent.ws;
  const visible = TOOLS.filter((t) => (!t.write || agent.scope === "write") && (t.available?.() ?? true));
  const id = msg.id;
  const isNotification = id === undefined;
  // A response from the client to a server request. This server sends none, so ignore it.
  if (!("method" in msg) && ("result" in msg || "error" in msg)) return null;
  if (msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return fail(id, -32600, "Invalid request");
  if (isNotification) return null;
  const p = msg.params ?? {};

  switch (msg.method) {
    case "initialize": {
      const asked = typeof p.protocolVersion === "string" ? p.protocolVersion : SUPPORTED[0];
      return ok(id, {
        protocolVersion: SUPPORTED.includes(asked) ? asked : SUPPORTED[0],
        capabilities: { tools: { listChanged: false }, prompts: { listChanged: false } },
        serverInfo: { name: "sales-tracker", title: "Sales Tracker", version: "1.1.0" },
        instructions: INSTRUCTIONS,
      });
    }
    case "ping":
      return ok(id, {});
    case "tools/list":
      return ok(id, {
        tools: visible.map(({ name, title, description, inputSchema, annotations }) => ({
          name,
          title,
          description,
          inputSchema,
          ...(annotations ? { annotations } : {}),
        })),
      });
    case "tools/call": {
      const tool = TOOLS.find((t) => t.name === p.name);
      if (!tool) return fail(id, -32602, `Unknown tool: ${String(p.name)}`);
      if (tool.write && agent.scope !== "write") {
        return ok(id, { content: [{ type: "text", text: "This API key is read-only. Ask for a key with write access." }], isError: true });
      }
      const args = p.arguments && typeof p.arguments === "object" && !Array.isArray(p.arguments) ? (p.arguments as Record<string, unknown>) : {};
      try {
        const result = await tool.run(ws, args, agent);
        return ok(id, {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
          structuredContent: result,
          isError: false,
        });
      } catch (e) {
        if (!(e instanceof ToolError)) console.error(`MCP tool ${tool.name} failed`, e);
        const message = e instanceof ToolError ? e.message : "The tool failed on the server. Try again.";
        return ok(id, { content: [{ type: "text", text: message }], isError: true });
      }
    }
    case "prompts/list":
      return ok(id, { prompts: PROMPTS });
    case "prompts/get": {
      try {
        const args = (p.arguments ?? {}) as Record<string, string>;
        return ok(id, await getPrompt(ws, String(p.name ?? ""), args));
      } catch (e) {
        return fail(id, -32602, e instanceof ToolError ? e.message : "Could not build the prompt.");
      }
    }
    case "resources/list":
      return ok(id, { resources: [] });
    case "resources/templates/list":
      return ok(id, { resourceTemplates: [] });
    default:
      return fail(id, -32601, `Method not found: ${msg.method}`);
  }
}

function unauthorized() {
  return NextResponse.json(fail(null, -32001, "Unauthorized. Send a Sales Tracker API key as: Authorization: Bearer <key>"), {
    status: 401,
    headers: { "WWW-Authenticate": 'Bearer realm="sales-tracker"' },
  });
}

export async function POST(req: NextRequest) {
  const agent = await agentForToken(bearer(req));
  if (!agent) return unauthorized();

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(fail(null, -32700, "Parse error"), { status: 400 });
  }

  const batch = Array.isArray(body);
  const messages = (batch ? body : [body]) as Rpc[];
  if (messages.length === 0 || messages.length > 50) {
    return NextResponse.json(fail(null, -32600, "Invalid request"), { status: 400 });
  }
  const replies = (await Promise.all(messages.map((m) => handle(agent, m && typeof m === "object" ? m : {})))).filter(
    (r): r is NonNullable<typeof r> => r !== null
  );
  // Only notifications or responses: accept with no body.
  if (replies.length === 0) return new NextResponse(null, { status: 202 });
  return NextResponse.json(batch ? replies : replies[0]);
}

// This server does not open server-to-client streams or keep sessions.
export async function GET() {
  return new NextResponse("Method Not Allowed", { status: 405, headers: { Allow: "POST" } });
}

export async function DELETE() {
  return new NextResponse("Method Not Allowed", { status: 405, headers: { Allow: "POST" } });
}
