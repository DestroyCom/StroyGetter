import * as http from "node:http";
import type { AddressInfo } from "node:net";
import * as net from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import {
  getYoutubeFetch,
  getYoutubeProxyUrl,
  getYoutubeYtDlpArgs,
  getYoutubeYtDlpOpt,
  probeProxy,
  resetProxyHealth,
  setProxyHealth,
} from "@/lib/youtube-network";

afterEach(() => {
  delete process.env.YOUTUBE_PROXY;
  delete process.env.YOUTUBE_PROXY_FALLBACK;
  delete process.env.YTDLP_FORCE_IPV4;
  resetProxyHealth();
});

/** A local port with nothing listening on it. */
async function closedPort(): Promise<number> {
  const srv = net.createServer();
  await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
  const { port } = srv.address() as AddressInfo;
  await new Promise<void>((r) => srv.close(() => r()));
  return port;
}

describe("getYoutubeYtDlpArgs", () => {
  it("always enables the node JS runtime", () => {
    expect(getYoutubeYtDlpArgs()).toEqual(["--js-runtimes", "node"]);
    expect(getYoutubeYtDlpOpt()).toEqual({ jsRuntimes: "node" });
  });

  it("adds --proxy and --force-ipv4 when configured", () => {
    process.env.YOUTUBE_PROXY = "socks5://warp:1080";
    process.env.YTDLP_FORCE_IPV4 = "true";
    expect(getYoutubeYtDlpArgs()).toEqual([
      "--js-runtimes",
      "node",
      "--proxy",
      "socks5://warp:1080",
      "--force-ipv4",
    ]);
    expect(getYoutubeYtDlpOpt()).toEqual({
      jsRuntimes: "node",
      proxy: "socks5://warp:1080",
      forceIpv4: true,
    });
  });
});

describe("getYoutubeProxyUrl", () => {
  it("ignores an empty value", () => {
    process.env.YOUTUBE_PROXY = "  ";
    expect(getYoutubeProxyUrl()).toBeUndefined();
  });

  it("rejects an unsupported protocol", () => {
    process.env.YOUTUBE_PROXY = "ftp://warp:1080";
    expect(() => getYoutubeProxyUrl()).toThrow(/not supported/);
  });
});

describe("getYoutubeFetch", () => {
  it("returns undefined without a proxy", () => {
    expect(getYoutubeFetch()).toBeUndefined();
  });

  it("routes requests through the HTTP proxy (CONNECT tunnel)", async () => {
    const target = http.createServer((_req, res) => res.end("from-target"));
    await new Promise<void>((r) => target.listen(0, "127.0.0.1", r));
    const targetPort = (target.address() as AddressInfo).port;

    // Minimal forward proxy: records CONNECT requests and tunnels them to the target.
    const tunnels: string[] = [];
    const proxy = http.createServer();
    proxy.on("connect", (req, clientSocket, head) => {
      tunnels.push(req.url ?? "");
      const upstream = net.connect(targetPort, "127.0.0.1", () => {
        clientSocket.write("HTTP/1.1 200 Connection Established\r\n\r\n");
        upstream.write(head);
        upstream.pipe(clientSocket);
        clientSocket.pipe(upstream);
      });
    });
    await new Promise<void>((r) => proxy.listen(0, "127.0.0.1", r));
    const proxyPort = (proxy.address() as AddressInfo).port;
    process.env.YOUTUBE_PROXY = `http://127.0.0.1:${proxyPort}`;

    try {
      const proxiedFetch = getYoutubeFetch();
      expect(proxiedFetch).toBeDefined();
      const res = await proxiedFetch?.(
        new Request(`http://youtube.test:${targetPort}/youtubei/v1/player`),
        { method: "POST", body: "{}" }
      );
      expect(await res?.text()).toBe("from-target");
      expect(tunnels).toEqual([`youtube.test:${targetPort}`]);
    } finally {
      proxy.close();
      target.close();
    }
  });
});

describe("proxy fallback", () => {
  it("probeProxy tells a listening port from a closed one", async () => {
    const srv = net.createServer();
    await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
    const open = (srv.address() as AddressInfo).port;
    try {
      expect(await probeProxy(`http://127.0.0.1:${open}`)).toBe(true);
      expect(await probeProxy(`http://127.0.0.1:${await closedPort()}`)).toBe(false);
    } finally {
      srv.close();
    }
  });

  it("drops --proxy when the proxy is down", () => {
    process.env.YOUTUBE_PROXY = "http://warp:1080";
    setProxyHealth("http://warp:1080", false);
    expect(getYoutubeYtDlpArgs()).toEqual(["--js-runtimes", "node"]);
  });

  it("keeps --proxy when fallback is disabled", () => {
    process.env.YOUTUBE_PROXY = "http://warp:1080";
    process.env.YOUTUBE_PROXY_FALLBACK = "false";
    setProxyHealth("http://warp:1080", false);
    expect(getYoutubeYtDlpArgs()).toContain("--proxy");
  });

  it("youtubei.js fetch retries directly when the proxy refuses connections", async () => {
    const target = http.createServer((_req, res) => res.end("direct"));
    await new Promise<void>((r) => target.listen(0, "127.0.0.1", r));
    const targetPort = (target.address() as AddressInfo).port;
    process.env.YOUTUBE_PROXY = `http://127.0.0.1:${await closedPort()}`;
    try {
      const proxiedFetch = getYoutubeFetch();
      const res = await proxiedFetch?.(
        new Request(`http://127.0.0.1:${targetPort}/youtubei/v1/player`),
        { method: "POST", body: "{}" }
      );
      expect(await res?.text()).toBe("direct");
      // Health is now marked down: yt-dlp calls skip the proxy too.
      expect(getYoutubeYtDlpArgs()).not.toContain("--proxy");
    } finally {
      target.close();
    }
  });

  it("youtubei.js fetch fails when fallback is disabled", async () => {
    process.env.YOUTUBE_PROXY = `http://127.0.0.1:${await closedPort()}`;
    process.env.YOUTUBE_PROXY_FALLBACK = "false";
    const proxiedFetch = getYoutubeFetch();
    await expect(proxiedFetch?.(new Request("http://127.0.0.1:9/x"))).rejects.toThrow();
  });
});
