// Session token logic. Uses Web Crypto so it runs in middleware and server code alike.
// Token format: v2.<userId>.<sessionVersion>.<expiresAtSeconds>.<hmac>
// Middleware only checks the signature and expiry. Server code also checks that the user still
// exists and that the session version matches, so a password change signs out old sessions.

const SESSION_DAYS = 30;

async function hmac(data: string): Promise<string | null> {
  const secret = process.env.SESSION_SECRET;
  if (!secret) return null;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(`sales-tracker:${data}`));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function signSession(userId: number, sessionVersion: number): Promise<string | null> {
  const exp = Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400;
  const body = `v2.${userId}.${sessionVersion}.${exp}`;
  const sig = await hmac(body);
  return sig ? `${body}.${sig}` : null;
}

export const SESSION_MAX_AGE = SESSION_DAYS * 86400;

export async function verifySession(token: string | undefined | null): Promise<{ userId: number; version: number } | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 5 || parts[0] !== "v2") return null;
  const [, uid, ver, exp, sig] = parts;
  const expected = await hmac(`v2.${uid}.${ver}.${exp}`);
  if (!expected || !safeEqual(sig, expected)) return null;
  if (Number(exp) < Date.now() / 1000) return null;
  const userId = Number(uid);
  const version = Number(ver);
  if (!Number.isInteger(userId) || !Number.isInteger(version)) return null;
  return { userId, version };
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
