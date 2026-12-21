import { afterEach, describe, expect, it } from "vitest";
import { resetProxyHealth } from "@/lib/youtube-network";
import { getBgutilArgs, getBgutilOpt } from "@/lib/ytdlp-bgutil";

afterEach(() => {
  delete process.env.BGUTIL_BASE_URL;
  delete process.env.YOUTUBE_PROXY;
  resetProxyHealth();
});

describe("getBgutilArgs", () => {
  it("carries the YouTube network args even without a PO token server", () => {
    expect(getBgutilArgs()).toEqual(["--js-runtimes", "node"]);
    expect(getBgutilOpt()).toEqual({ jsRuntimes: "node" });
  });

  it("combines the PO token provider and the proxy", () => {
    process.env.BGUTIL_BASE_URL = "http://bgutil:4416";
    process.env.YOUTUBE_PROXY = "http://warp:1080";
    expect(getBgutilArgs()).toEqual([
      "--extractor-args",
      "youtubepot-bgutilhttp:base_url=http://bgutil:4416",
      "--js-runtimes",
      "node",
      "--proxy",
      "http://warp:1080",
    ]);
    expect(getBgutilOpt()).toEqual({
      extractorArgs: "youtubepot-bgutilhttp:base_url=http://bgutil:4416",
      jsRuntimes: "node",
      proxy: "http://warp:1080",
    });
  });
});
