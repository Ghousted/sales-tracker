// Reads a public web page for agents. Blocks private and internal addresses, so the server
// cannot be used to reach its own network (SSRF). Every redirect is checked again.

import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";

const MAX_BYTES = 1_500_000;
const TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 4;
const MAX_TEXT = 12_000;

const blocked = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const)
  blocked.addSubnet(net, bits, "ipv4");
for (const [net, bits] of [
  ["::", 128],
  ["::1", 128],
  ["64:ff9b::", 96],
  ["100::", 64],
  ["2001:db8::", 32],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const)
  blocked.addSubnet(net, bits, "ipv6");

/** True when the address is private, internal or reserved. */
export function isBlockedAddress(address: string): boolean {
  const v = isIP(address);
  if (v === 4) return blocked.check(address, "ipv4");
  if (v === 6) {
    const mapped = address.toLowerCase().match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return blocked.check(mapped[1], "ipv4");
    if (/^::ffff:/i.test(address)) return true;
    return blocked.check(address, "ipv6");
  }
  return true;
}

/** DNS lookup that refuses private addresses. It runs at connect time, so DNS rebinding cannot slip past it. */
const safeLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, "", 0);
    const list = (addresses as unknown as LookupAddress[]).filter((a) => !isBlockedAddress(a.address));
    if (list.length === 0) return callback(new Error("BLOCKED_ADDRESS"), "", 0);
    if ((options as { all?: boolean }).all) return (callback as unknown as (e: null, a: LookupAddress[]) => void)(null, list);
    callback(null, list[0].address, list[0].family);
  });
};

export class FetchError extends Error {}

function checkUrl(raw: string): URL {
  let url: URL;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) && !/^https?:\/\//i.test(raw)) throw new FetchError("Only http and https URLs work.");
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    throw new FetchError("That is not a valid URL.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new FetchError("Only http and https URLs work.");
  if (url.username || url.password) throw new FetchError("URLs with a user name or password are not allowed.");
  if (url.port && url.port !== "80" && url.port !== "443") throw new FetchError("Only ports 80 and 443 are allowed.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && isBlockedAddress(host)) throw new FetchError("Private and internal addresses are not allowed.");
  if (/^(localhost|.*\.local|.*\.internal|.*\.localhost)$/i.test(host)) throw new FetchError("Private and internal addresses are not allowed.");
  return url;
}

type Raw = { status: number; location: string | null; type: string; body: string };

function getOnce(url: URL): Promise<Raw> {
  return new Promise((resolve, reject) => {
    const mod = url.protocol === "https:" ? https : http;
    const req = mod.get(
      url,
      {
        lookup: safeLookup,
        timeout: TIMEOUT_MS,
        headers: {
          "User-Agent": "SalesTrackerBot/1.0 (business research)",
          Accept: "text/html,application/xhtml+xml,text/plain;q=0.8",
          "Accept-Language": "en",
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const location = typeof res.headers.location === "string" ? res.headers.location : null;
        const type = String(res.headers["content-type"] ?? "");
        if (status >= 300 && status < 400) {
          res.resume();
          return resolve({ status, location, type, body: "" });
        }
        if (!/text\/html|application\/xhtml|text\/plain/i.test(type)) {
          res.resume();
          return reject(new FetchError(`The page is not HTML or text (${type || "unknown type"}).`));
        }
        let size = 0;
        const chunks: Buffer[] = [];
        res.on("data", (c: Buffer) => {
          size += c.length;
          if (size > MAX_BYTES) {
            req.destroy();
            resolve({ status, location, type, body: Buffer.concat(chunks).toString("utf8") });
            return;
          }
          chunks.push(c);
        });
        res.on("end", () => resolve({ status, location, type, body: Buffer.concat(chunks).toString("utf8") }));
        res.on("error", reject);
      }
    );
    req.on("timeout", () => req.destroy(new FetchError("The site took too long to answer.")));
    req.on("error", (e) => {
      if (e instanceof FetchError) return reject(e);
      if (e.message === "BLOCKED_ADDRESS") return reject(new FetchError("Private and internal addresses are not allowed."));
      reject(new FetchError(`Could not reach the site (${(e as NodeJS.ErrnoException).code ?? e.message}).`));
    });
  });
}

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", trade: "™", copy: "©", reg: "®",
  mdash: "—", ndash: "–", hellip: "…", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", middot: "·", bull: "•",
};
function decode(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (_, n) => ENTITIES[n.toLowerCase()] ?? " ");
}

function attr(tag: string, name: string): string | null {
  const m = tag.match(new RegExp(`${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return m ? decode(m[2] ?? m[3] ?? m[4] ?? "") : null;
}

export type SitePage = {
  url: string;
  status: number;
  title: string | null;
  description: string | null;
  emails: string[];
  phones: string[];
  social: string[];
  useful_links: { text: string; url: string }[];
  text: string;
  truncated: boolean;
};

/** Pulls the parts of a page that help with lead research. */
export function extract(html: string, base: URL, status: number): SitePage {
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  const metaTags = html.match(/<meta\b[^>]*>/gi) ?? [];
  const desc = metaTags.find((t) => /name\s*=\s*["']?description/i.test(t) || /property\s*=\s*["']?og:description/i.test(t));

  const emails = new Set<string>();
  const phones = new Set<string>();
  const social = new Set<string>();
  const links: { text: string; url: string }[] = [];
  const seen = new Set<string>();

  for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const href = attr(m[1], "href");
    if (!href) continue;
    const text = decode(m[2].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim().slice(0, 80);
    if (/^mailto:/i.test(href)) {
      const e = href.slice(7).split("?")[0].trim().toLowerCase();
      if (/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(e)) emails.add(e);
      continue;
    }
    if (/^tel:/i.test(href)) {
      const p = decodeURIComponent(href.slice(4)).trim();
      if (p.replace(/\D/g, "").length >= 7) phones.add(p);
      continue;
    }
    let abs: URL;
    try {
      abs = new URL(href, base);
    } catch {
      continue;
    }
    if (abs.protocol !== "http:" && abs.protocol !== "https:") continue;
    if (/(^|\.)(linkedin|facebook|instagram|x|twitter|tiktok|youtube)\.com$/i.test(abs.hostname)) {
      social.add(abs.href.split("?")[0]);
      continue;
    }
    const sameSite = abs.hostname.replace(/^www\./, "") === base.hostname.replace(/^www\./, "");
    const key = abs.origin + abs.pathname;
    if (sameSite && !seen.has(key) && /contact|about|team|branch|location|store|clinic|career|leadership|management/i.test(abs.pathname + " " + text)) {
      seen.add(key);
      links.push({ text, url: key });
    }
  }

  const body = html
    .replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(br|p|div|li|h[1-6]|tr|section|article|header|footer)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  const text = decode(body)
    .replace(/[ \t\f\r]+/g, " ")
    .replace(/\n\s*/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  for (const m of text.matchAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)) {
    const e = m[0].toLowerCase();
    if (!/\.(png|jpe?g|gif|svg|webp)$/.test(e)) emails.add(e);
  }

  return {
    url: base.href,
    status,
    title: title ? decode(title).replace(/\s+/g, " ").trim().slice(0, 200) : null,
    description: desc ? attr(desc, "content")?.slice(0, 500) ?? null : null,
    emails: [...emails].slice(0, 20),
    phones: [...phones].slice(0, 20),
    social: [...social].slice(0, 20),
    useful_links: links.slice(0, 25),
    text: text.slice(0, MAX_TEXT),
    truncated: text.length > MAX_TEXT,
  };
}

/** Fetches a public page and returns its useful parts. Throws FetchError with a plain message on failure. */
export async function fetchSite(raw: string): Promise<SitePage> {
  let url = checkUrl(String(raw ?? "").trim());
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const r = await getOnce(url);
    if (r.status >= 300 && r.status < 400) {
      if (!r.location) throw new FetchError("The site sent a redirect with no address.");
      url = checkUrl(new URL(r.location, url).href);
      continue;
    }
    if (r.status >= 400) throw new FetchError(`The site answered with HTTP ${r.status}.`);
    return extract(r.body, url, r.status);
  }
  throw new FetchError("The site redirected too many times.");
}
