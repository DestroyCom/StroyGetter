import { describe, expect, it } from "vitest";
import { buildMergeFormat } from "@/lib/video-download";
import { extractVideoFormats } from "@/lib/ytdlp-info";

describe("extractVideoFormats", () => {
  it("keeps one H.264 video-only format per label, best first", () => {
    const formats = extractVideoFormats({
      formats: [
        { format_id: "18", height: 360, vcodec: "avc1.42001E", acodec: "mp4a.40.2" },
        {
          format_id: "134",
          height: 360,
          format_note: "360p",
          vcodec: "avc1.4d401e",
          acodec: "none",
        },
        {
          format_id: "137",
          height: 1080,
          format_note: "1080p",
          vcodec: "avc1.640028",
          acodec: "none",
        },
        { format_id: "248", height: 1080, format_note: "1080p", vcodec: "vp9", acodec: "none" },
        {
          format_id: "399",
          height: 1080,
          format_note: "1080p",
          vcodec: "avc1.64002a",
          acodec: "none",
        },
        { format_id: "sb0", height: 90, vcodec: "none", acodec: "none" },
      ],
    });
    expect(formats).toEqual([
      { itag: 137, qualityLabel: "1080p", height: 1080 },
      { itag: 134, qualityLabel: "360p", height: 360 },
    ]);
  });

  it("returns an empty list when yt-dlp gave no formats", () => {
    expect(extractVideoFormats({})).toEqual([]);
  });
});

describe("buildMergeFormat", () => {
  it("prefers AAC audio so the MP4 merge is a stream copy", () => {
    expect(buildMergeFormat("137")).toBe("137+ba[ext=m4a]/137+ba[acodec^=mp4a]/137+ba");
  });

  it("falls back to the same height when the itag is no longer offered", () => {
    expect(buildMergeFormat("137", 1080)).toBe(
      "137+ba[ext=m4a]/137+ba[acodec^=mp4a]/137+ba" +
        "/bv*[height<=1080][vcodec^=avc1]+ba[ext=m4a]/bv*[height<=1080]+ba/b[height<=1080]"
    );
  });
});
