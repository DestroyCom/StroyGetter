import * as net from "node:net";
import { type Dispatcher, ProxyAgent, Socks5ProxyAgent } from "undici";
import { getLog } from "@/lib/request-context";

/**
 * Network settings shared by every YouTube request (yt-dlp + youtubei.js).
 *
 * YouTube flags IPs that download a lot ("Sign in to confirm you're not a bot").
 * Routing YouTube traffic through another egress (Cloudflare WARP, a residential
 * proxy, ...) is the fix that keeps working once the server IP is burned. Only
 * YouTube goes through the proxy: TikTok, Twitch and the lyrics providers keep
 * the server's own IP.
 *
 * Env:
 * - YOUTUBE_PROXY           http://, https:// or socks5:// URL (optional)
 * - YOUTUBE_PROXY_FALLBACK  "false" to never fall back to the server IP when the
 *                           proxy is unreachable (default: fall back)
 * - YTDLP_FORCE_IPV4        "true" to pass --force-ipv4 (avoids a flagged IPv6 /64)
 */

const SUPPORTED_PROXY_PROTOCOLS = new Set(["http:", "https:", "socks5:", "socks5h:"]);
const DEFAULT_PORTS: Record<string, number> = {
  "http:": 80,
  "https:": 443,
  "socks5:": 1080,
  "socks5h:": 1080,
};
const HEALTH_CHECK_INTERVAL_MS = 30_000;
const HEALTH_CHECK_TIMEOUT_MS = 3_000;

export function getYoutubeProxyUrl(): string | undefined {
  const raw = process.env.YOUTUBE_PROXY?.trim();
  if (!raw) return undefined;
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error("YOUTUBE_PROXY is not a valid URL");
  }
  if (!SUPPORTED_PROXY_PROTOCOLS.has(parsed.protocol)) {
    throw new Error(`YOUTUBE_PROXY protocol ${parsed.protocol} is not supported`);
  }
  return raw;
}

function fallbackEnabled(): boolean {
  return process.env.YOUTUBE_PROXY_FALLBACK !== "false";
}

function forceIpv4(): boolean {
  return process.env.YTDLP_FORCE_IPV4 === "true";
}

// ── Proxy health ─────────────────────────────────────────────────────────────
// A background TCP probe tells whether the proxy is reachable. When it is not
// (e.g. the WARP container is down) and fallback is enabled, YouTube requests
// go out through the server's own IP instead of failing.

const health = new Map<string, boolean>();
let healthTimer: NodeJS.Timeout | null = null;

export function probeProxy(
  proxyUrl: string,
  timeoutMs = HEALTH_CHECK_TIMEOUT_MS
): Promise<boolean> {
  const { hostname, port, protocol } = new URL(proxyUrl);
  const host = hostname.replace(/^\[|\]$/g, "");
  return new Promise((resolve) => {
    const socket = net.connect({ host, port: Number(port) || DEFAULT_PORTS[protocol] });
    const done = (ok: boolean) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs, () => done(false));
    socket.once("connect", () => done(true));
    socket.once("error", () => done(false));
  });
}

export function setProxyHealth(proxyUrl: string, healthy: boolean): void {
  const previous = health.get(proxyUrl);
  health.set(proxyUrl, healthy);
  if (previous === healthy) return;
  const log = getLog("youtube-network");
  if (!healthy) {
    log.warn(
      { fallback: fallbackEnabled() },
      fallbackEnabled()
        ? "YouTube proxy unreachable, falling back to the server IP"
        : "YouTube proxy unreachable, fallback disabled"
    );
  } else if (previous === false) {
    log.info("YouTube proxy reachable again");
  }
}

async function runHealthCheck(): Promise<void> {
  const proxy = getYoutubeProxyUrl();
  if (!proxy) return;
  setProxyHealth(proxy, await probeProxy(proxy));
}

function ensureHealthCheck(): void {
  if (healthTimer || !getYoutubeProxyUrl()) return;
  void runHealthCheck();
  healthTimer = setInterval(() => void runHealthCheck(), HEALTH_CHECK_INTERVAL_MS);
  healthTimer.unref();
}

/** Test helper: forget health state and stop the background probe. */
export function resetProxyHealth(): void {
  health.clear();
  if (healthTimer) clearInterval(healthTimer);
  healthTimer = null;
}

/**
 * The proxy to use right now, or undefined to go direct.
 * Optimistic until the first probe answers.
 */
function getActiveYoutubeProxy(): string | undefined {
  const proxy = getYoutubeProxyUrl();
  if (!proxy) return undefined;
  ensureHealthCheck();
  if (health.get(proxy) === false && fallbackEnabled()) return undefined;
  return proxy;
}

// ── yt-dlp ───────────────────────────────────────────────────────────────────

/**
 * Extra CLI args for every YouTube yt-dlp spawn.
 * `--js-runtimes node` is always set: since 2025.11 yt-dlp needs a JS runtime
 * to solve YouTube's n/sig challenges, and only Deno is enabled by default.
 */
export function getYoutubeYtDlpArgs(): string[] {
  const args = ["--js-runtimes", "node"];
  const proxy = getActiveYoutubeProxy();
  if (proxy) args.push("--proxy", proxy);
  if (forceIpv4()) args.push("--force-ipv4");
  return args;
}

/** Same as getYoutubeYtDlpArgs, as a youtube-dl-exec option object. */
export function getYoutubeYtDlpOpt(): {
  jsRuntimes: "node";
  proxy?: string;
  forceIpv4?: true;
} {
  const proxy = getActiveYoutubeProxy();
  return {
    jsRuntimes: "node" as const,
    ...(proxy ? { proxy } : {}),
    ...(forceIpv4() ? { forceIpv4: true as const } : {}),
  };
}

// ── youtubei.js ──────────────────────────────────────────────────────────────

function createProxyDispatcher(proxyUrl: string): Dispatcher {
  const { protocol } = new URL(proxyUrl);
  if (protocol === "socks5:" || protocol === "socks5h:") {
    return new Socks5ProxyAgent(proxyUrl);
  }
  return new ProxyAgent(proxyUrl);
}

const PROXY_CONNECTION_ERROR_CODES = new Set([
  "UND_ERR_PRX_CONN",
  "ECONNREFUSED",
  "EHOSTUNREACH",
  "ENOTFOUND",
  "EAI_AGAIN",
]);

function isProxyConnectionError(err: unknown): boolean {
  let cur: unknown = err;
  for (let i = 0; i < 5 && cur && typeof cur === "object"; i++) {
    const code = (cur as { code?: unknown }).code;
    if (typeof code === "string" && PROXY_CONNECTION_ERROR_CODES.has(code)) return true;
    cur = (cur as { cause?: unknown }).cause;
  }
  return false;
}

/**
 * fetch implementation for youtubei.js that routes through YOUTUBE_PROXY,
 * or undefined when no proxy is configured (youtubei.js then uses global fetch).
 * Falls back to a direct request when the proxy is down and fallback is enabled.
 */
export function getYoutubeFetch(): typeof fetch | undefined {
  const configured = getYoutubeProxyUrl();
  if (!configured) return undefined;
  const dispatcher = createProxyDispatcher(configured);
  return async (input, init) => {
    if (!getActiveYoutubeProxy()) return fetch(input, init);
    // Clone first: a Request body can only be read once, the retry needs its own copy.
    const retryInput = input instanceof Request ? input.clone() : input;
    try {
      return await fetch(input, { ...init, dispatcher } as RequestInit);
    } catch (err) {
      if (!fallbackEnabled() || !isProxyConnectionError(err)) throw err;
      setProxyHealth(configured, false);
      return fetch(retryInput, init);
    }
  };
}
