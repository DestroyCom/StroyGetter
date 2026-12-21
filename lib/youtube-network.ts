import { type Dispatcher, ProxyAgent, Socks5ProxyAgent } from "undici";

/**
 * Network settings shared by every YouTube request (yt-dlp + youtubei.js).
 *
 * YouTube flags datacenter IPs ("Sign in to confirm you're not a bot").
 * Routing YouTube traffic through another egress (Cloudflare WARP, a home
 * connection over WireGuard/Tailscale, or a residential proxy) is the fix that
 * keeps working once the server IP is burned. Only YouTube goes through the
 * proxy: TikTok, Twitch and the lyrics providers keep the server's own IP.
 *
 * Env:
 * - YOUTUBE_PROXY      http://, https:// or socks5:// URL (optional)
 * - YTDLP_FORCE_IPV4   "true" to pass --force-ipv4 (avoids flagged IPv6 /64)
 */

const SUPPORTED_PROXY_PROTOCOLS = new Set(["http:", "https:", "socks5:", "socks5h:"]);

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

function forceIpv4(): boolean {
  return process.env.YTDLP_FORCE_IPV4 === "true";
}

/**
 * Extra CLI args for every YouTube yt-dlp spawn.
 * `--js-runtimes node` is always set: since 2025.11 yt-dlp needs a JS runtime
 * to solve YouTube's n/sig challenges, and only Deno is enabled by default.
 */
export function getYoutubeYtDlpArgs(): string[] {
  const args = ["--js-runtimes", "node"];
  const proxy = getYoutubeProxyUrl();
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
  const proxy = getYoutubeProxyUrl();
  return {
    jsRuntimes: "node" as const,
    ...(proxy ? { proxy } : {}),
    ...(forceIpv4() ? { forceIpv4: true as const } : {}),
  };
}

function createProxyDispatcher(proxyUrl: string): Dispatcher {
  const { protocol } = new URL(proxyUrl);
  if (protocol === "socks5:" || protocol === "socks5h:") {
    return new Socks5ProxyAgent(proxyUrl);
  }
  return new ProxyAgent(proxyUrl);
}

/**
 * fetch implementation for youtubei.js that routes through YOUTUBE_PROXY,
 * or undefined when no proxy is configured (youtubei.js then uses global fetch).
 */
export function getYoutubeFetch(): typeof fetch | undefined {
  const proxy = getYoutubeProxyUrl();
  if (!proxy) return undefined;
  const dispatcher = createProxyDispatcher(proxy);
  return (input, init) => fetch(input, { ...init, dispatcher } as RequestInit);
}
