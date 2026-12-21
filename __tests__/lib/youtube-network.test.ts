import * as http from "node:http";
import type { AddressInfo } from "node:net";
import * as net from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import {
  getYoutubeFetch,
  getYoutubeProxyUrl,
  getYoutubeYtDlpArgs,
  getYoutubeYtDlpOpt,
} from "@/lib/youtube-network";

afterEach(() => {
  delete process.env.YOUTUBE_PROXY;
  delete process.env.YTDLP_FORCE_IPV4;
});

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
