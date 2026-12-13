import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { randomBytes, scrypt as scryptCb, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import { sql } from "@/lib/db";
import { SESSION_COOKIE, WORKSPACE_COOKIE } from "@/lib/constants";
import { verifySession } from "@/lib/session";

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number, opts: object) => Promise<Buffer>;

const DEFAULT_ALLOWED = ["clydepadua091@gmail.com", "clyde@blocckat.com"];

/** Emails that may sign in. Set ALLOWED_EMAILS (comma separated) to change the list. */
export function allowedEmails(): string[] {
  const env = process.env.ALLOWED_EMAILS;
  const list = env ? env.split(",") : DEFAULT_ALLOWED;
  return list.map((e) => e.trim().toLowerCase()).filter(Boolean);
}

export function normalizeEmail(v: string | null | undefined): string | null {
  const e = (v ?? "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null;
}

/* ---------- passwords ---------- */

const SCRYPT = { N: 16384, r: 8, p: 1, len: 64 };

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, SCRYPT.len, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, n, r, p, saltB64, hashB64] = stored.split("$");
  if (algo !== "scrypt" || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, "base64");
  const actual = await scrypt(password, Buffer.from(saltB64, "base64"), expected.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
  });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** Constant-time string compare for secrets of any length. */
export function secretEquals(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

/* ---------- users and workspaces ---------- */

export type User = {
  id: number;
  email: string;
  name: string | null;
  has_password: boolean;
  session_version: number;
};

export type Workspace = {
  id: number;
  name: string;
  description: string | null;
  website: string | null;
};

/** Finds or creates the account for an allowed email, and makes it a member of every workspace. */
export async function ensureUser(email: string): Promise<User & { password_hash: string | null }> {
  const rows = await sql<User & { password_hash: string | null }>(
    `INSERT INTO users (email) VALUES ($1)
     ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email
     RETURNING id, email, name, password_hash, session_version, (password_hash IS NOT NULL) AS has_password`,
    [email]
  );
  const user = rows[0];
  await sql(
    `INSERT INTO workspace_members (workspace_id, user_id)
     SELECT w.id, $1 FROM workspaces w ON CONFLICT DO NOTHING`,
    [user.id]
  );
  return user;
}

export type Context = { user: User; workspace: Workspace; workspaces: Workspace[] };

/** The signed-in user and their current workspace, or null. Cached for one request. */
export const getContext = cache(async (): Promise<Context | null> => {
  const jar = await cookies();
  const session = await verifySession(jar.get(SESSION_COOKIE)?.value);
  if (!session) return null;
  const users = await sql<User>(
    `SELECT id, email, name, session_version, (password_hash IS NOT NULL) AS has_password
     FROM users WHERE id = $1`,
    [session.userId]
  );
  const user = users[0];
  if (!user || user.session_version !== session.version) return null;
  if (!allowedEmails().includes(user.email)) return null;
  const workspaces = await sql<Workspace>(
    `SELECT w.id, w.name, w.description, w.website FROM workspaces w
     JOIN workspace_members m ON m.workspace_id = w.id AND m.user_id = $1
     ORDER BY w.name ASC, w.id ASC`,
    [user.id]
  );
  if (workspaces.length === 0) return null;
  const wanted = Number(jar.get(WORKSPACE_COOKIE)?.value);
  const workspace = workspaces.find((w) => w.id === wanted) ?? workspaces[0];
  return { user, workspace, workspaces };
});

/** Like getContext, but sends the visitor to the sign-in page when there is no valid session. */
export async function requireContext(): Promise<Context> {
  const ctx = await getContext();
  if (!ctx) redirect("/login");
  return ctx;
}

/** The current workspace id for data queries. */
export async function wsId(): Promise<number> {
  return (await requireContext()).workspace.id;
}
