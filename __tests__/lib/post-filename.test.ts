import { describe, expect, it } from "vitest";
import { imageExtension, postItemName } from "@/lib/post-filename";

describe("post file names", () => {
  it("adds the position only to posts with several items", () => {
    expect(postItemName("@user-Hello-12", 3, 5)).toBe("@user-Hello-12-3");
    expect(postItemName("@user-Hello-12", 1, 1)).toBe("@user-Hello-12");
  });

  it("follows the image type", () => {
    expect(imageExtension("image/webp")).toBe("webp");
    expect(imageExtension("image/jpeg")).toBe("jpg");
    expect(imageExtension("application/octet-stream")).toBe("jpg");
  });
});
