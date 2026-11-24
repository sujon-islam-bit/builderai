import "server-only";

import dns from "node:dns/promises";
import net from "node:net";
import { ToolInputError } from "./types";

/**
 * fetch with basic SSRF protection for tools that call user- or model-chosen URLs.
 *
 * Agents run on *your* server, so without this an agent could be asked to call
 * `http://localhost:5432` or a cloud metadata endpoint (169.254.169.254).
 * We resolve the hostname and refuse private, loopback and link-local
 * addresses (IPv4 and IPv6, including IPv6 forms that embed an IPv4 address),
 * re-check every redirect hop, and drop credentials when a redirect leaves the
 * original site.
 *
 * Known limit (DNS rebinding): the check and the connection resolve DNS
 * separately, so a hostile DNS server can answer "public" to our lookup and
 * "private" to fetch's. Closing that gap means pinning the checked IP for the
 * connection (e.g. `node:http`/`node:https` requests with a `lookup` option
 * that validates each address) or sending tool traffic through an egress proxy
 * that enforces the same rules.
 *
 * A response that is too large is stopped early so a hostile server cannot
 * exhaust memory.
 */

/** Largest response body a tool reads (bytes). The rest is cut off, so a huge body can't
 * exhaust memory. */
export const MAX_RESPONSE_BYTES = 1024 * 1024;

function isPrivateIPv4(ip: string): boolean {
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
    (a === 169 && b === 254) || // link-local / cloud metadata
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224 // multicast & reserved
  );
}

// Parse an IPv6 address into its eight 16-bit groups (handles "::", zone ids and a dotted
// IPv4 tail). Returns null when the address is malformed.
function ipv6Groups(ip: string): number[] | null {
  let address = ip.toLowerCase().split("%")[0];
  const dotted = /^(.+):(\d+\.\d+\.\d+\.\d+)$/.exec(address);
  if (dotted) {
    if (!net.isIPv4(dotted[2])) return null;
    const [a, b, c, d] = dotted[2].split(".").map(Number);
    address = `${dotted[1]}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const halves = address.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const fill = halves.length === 2 ? 8 - head.length - tail.length : 0;
  if (fill < 0 || (halves.length === 2 && fill === 0)) return null;
  const groups = [...head, ...Array<string>(fill).fill("0"), ...tail].map((g) => (/^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN));
  return groups.length === 8 && groups.every((g) => !Number.isNaN(g)) ? groups : null;
}

/** The IPv4 address carried in two 16-bit IPv6 groups. */
const embeddedIPv4 = (hi: number, lo: number) => `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;

function isPrivateIPv6(ip: string): boolean {
  const g = ipv6Groups(ip);
  if (!g) return true; // can't tell what it is: refuse
  const zero = (from: number, to: number) => g.slice(from, to).every((x) => x === 0);

  if (zero(0, 6)) return true; // ::/96: unspecified (::), loopback (::1), deprecated IPv4-compatible
  if (zero(0, 5) && g[5] === 0xffff) return isPrivateIPv4(embeddedIPv4(g[6], g[7])); // IPv4-mapped ::ffff:0:0/96
  if (g[0] === 0x64 && g[1] === 0xff9b && zero(2, 6)) return isPrivateIPv4(embeddedIPv4(g[6], g[7])); // NAT64 64:ff9b::/96
  if (g[0] === 0x64 && g[1] === 0xff9b && g[2] === 1) return true; // local-use NAT64 64:ff9b:1::/48
  if (g[0] === 0x2002) return isPrivateIPv4(embeddedIPv4(g[1], g[2])); // 6to4 2002::/16
  if (g[0] === 0x2001 && (g[1] === 0 || g[1] === 0xdb8)) return true; // Teredo 2001::/32, documentation 2001:db8::/32
  if (g[0] === 0x100 && zero(1, 4)) return true; // discard-only 100::/64
  if ((g[0] & 0xfe00) === 0xfc00) return true; // unique local fc00::/7
  if ((g[0] & 0xffc0) === 0xfe80) return true; // link-local fe80::/10
  if ((g[0] & 0xffc0) === 0xfec0) return true; // deprecated site-local fec0::/10
  if ((g[0] & 0xff00) === 0xff00) return true; // multicast ff00::/8
  return false;
}

export function isPrivateAddress(ip: string): boolean {
  if (net.isIPv4(ip)) return isPrivateIPv4(ip);
  return isPrivateIPv6(ip);
}

export async function assertPublicUrl(url: URL): Promise<void> {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new ToolInputError(`Only http and https URLs are allowed (got ${url.protocol}).`);
  }
  if (process.env.ALLOW_PRIVATE_NETWORK_REQUESTS === "true") return;

  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  if (hostname === "localhost" || hostname.endsWith(".localhost") || hostname.endsWith(".internal")) {
    throw new ToolInputError(`Requests to ${hostname} are blocked.`);
  }

  // Owner-managed block list (admin panel → Moderation).
  try {
    const { getAdminSettingsCached } = await import("@/lib/admin/settings");
    const settings = await getAdminSettingsCached();
    const blocked = settings.blockedDomains.some(
      (domain) => hostname === domain || hostname.endsWith(`.${domain}`),
    );
    if (blocked) throw new ToolInputError(`Requests to ${hostname} are blocked.`);
  } catch (error) {
    if (error instanceof ToolInputError) throw error;
    // Settings unavailable: the built-in private/local guards above still apply.
  }

  const addresses = net.isIP(hostname)
    ? [hostname]
    : (await dns.lookup(hostname, { all: true, verbatim: true }).catch(() => {
        throw new ToolInputError(`Could not resolve host "${hostname}".`);
      })).map((a) => a.address);

  if (addresses.some(isPrivateAddress)) {
    throw new ToolInputError(
      `Requests to private network addresses are blocked (${hostname}). ` +
        "Set ALLOW_PRIVATE_NETWORK_REQUESTS=true for local development.",
    );
  }
}

/** Headers still sent after a redirect to another site. Everything else (auth, cookies, API keys) is dropped. */
const CROSS_ORIGIN_HEADERS = new Set(["accept", "accept-language", "user-agent"]);

function keepHeaders(headers: Record<string, string>, keep: (name: string) => boolean): Record<string, string> {
  return Object.fromEntries(Object.entries(headers).filter(([name]) => keep(name.toLowerCase())));
}

export interface SafeFetchOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
  maxRedirects?: number;
}

export async function safeFetch(input: string, options: SafeFetchOptions = {}): Promise<Response> {
  const { method = "GET", body, timeoutMs = 15_000, maxRedirects = 3 } = options;
  const signals = [AbortSignal.timeout(timeoutMs)];
  if (options.signal) signals.push(options.signal);
  const signal = AbortSignal.any(signals);

  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new ToolInputError(`"${input}" is not a valid URL.`);
  }

  let currentMethod = method;
  let currentBody = body;
  let currentHeaders = { ...options.headers };
  for (let hop = 0; hop <= maxRedirects; hop++) {
    await assertPublicUrl(url);
    const response = await fetch(url, {
      method: currentMethod,
      headers: currentHeaders,
      body: currentMethod === "GET" || currentMethod === "HEAD" ? undefined : currentBody,
      signal,
      redirect: "manual",
    });

    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      await response.body?.cancel().catch(() => {}); // free the connection
      const next = new URL(location, url);
      if (response.status === 303 || ((response.status === 301 || response.status === 302) && currentMethod === "POST")) {
        currentMethod = "GET";
        currentBody = undefined;
        currentHeaders = keepHeaders(currentHeaders, (name) => name !== "content-type" && name !== "content-length");
      }
      // Like the fetch spec (and more strictly): never forward credentials or custom headers to another site.
      if (next.origin !== url.origin) {
        const sendsBody = currentBody !== undefined && currentMethod !== "GET" && currentMethod !== "HEAD";
        currentHeaders = keepHeaders(currentHeaders, (name) => CROSS_ORIGIN_HEADERS.has(name) || (sendsBody && name === "content-type"));
      }
      url = next;
      continue;
    }
    return response;
  }
  throw new ToolInputError(`Too many redirects (more than ${maxRedirects}).`);
}

/**
 * Read a response body as text, stopping after `maxBytes` (the rest is never
 * downloaded), so a huge or endless response can't exhaust the server's memory.
 */
export async function readTextCapped(
  response: Response,
  maxBytes = MAX_RESPONSE_BYTES,
): Promise<{ text: string; truncated: boolean }> {
  if (!response.body) return { text: "", truncated: false };
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let received = 0;
  let truncated = false;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    const room = maxBytes - received;
    if (value.byteLength > room) {
      text += decoder.decode(value.subarray(0, room), { stream: true });
      truncated = true;
      await reader.cancel().catch(() => {});
      break;
    }
    received += value.byteLength;
    text += decoder.decode(value, { stream: true });
  }
  return { text: text + decoder.decode(), truncated };
}
