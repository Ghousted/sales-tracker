import { createHash, randomBytes } from "node:crypto";
import { sql } from "@/lib/db";

export type ApiKey = {
  id: number;
  workspace_id: number;
  workspace_name: string;
  name: string;
  key_prefix: string;
  created_at: string;
  last_used_at: string | null;
};

function hashKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

/** Makes a new key. The full key is returned once and never stored. */
export async function createApiKey(ws: number, userId: number, name: string): Promise<string> {
  const key = `st_${randomBytes(24).toString("base64url")}`;
  await sql(
    `INSERT INTO api_keys (workspace_id, user_id, name, key_prefix, key_hash) VALUES ($1, $2, $3, $4, $5)`,
    [ws, userId, name, key.slice(0, 10), hashKey(key)]
  );
  return key;
}

export async function listApiKeys(userId: number): Promise<ApiKey[]> {
  return sql<ApiKey>(
    `SELECT k.id, k.workspace_id, w.name AS workspace_name, k.name, k.key_prefix,
            k.created_at::text AS created_at, k.last_used_at::text AS last_used_at
     FROM api_keys k JOIN workspaces w ON w.id = k.workspace_id
     JOIN workspace_members m ON m.workspace_id = k.workspace_id AND m.user_id = $1
     WHERE k.revoked_at IS NULL ORDER BY w.name, k.created_at DESC`,
    [userId]
  );
}

export async function revokeApiKey(userId: number, id: number): Promise<void> {
  await sql(
    `UPDATE api_keys k SET revoked_at = now() FROM workspace_members m
     WHERE k.id = $1 AND m.workspace_id = k.workspace_id AND m.user_id = $2`,
    [id, userId]
  );
}

/** Returns the workspace for a valid, unrevoked key, and records when it was last used. */
export async function resolveApiKey(key: string): Promise<{ workspaceId: number; keyId: number } | null> {
  if (!/^st_[A-Za-z0-9_-]{20,}$/.test(key)) return null;
  const rows = await sql<{ id: number; workspace_id: number }>(
    `UPDATE api_keys SET last_used_at = now()
     WHERE key_hash = $1 AND revoked_at IS NULL RETURNING id, workspace_id`,
    [hashKey(key)]
  );
  return rows[0] ? { workspaceId: rows[0].workspace_id, keyId: rows[0].id } : null;
}
