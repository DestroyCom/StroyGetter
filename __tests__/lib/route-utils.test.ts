import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildContentDisposition, cleanFiles } from "@/lib/route-utils";

describe("buildContentDisposition", () => {
  it("returns an ASCII filename plus a UTF-8 filename*", () => {
    expect(buildContentDisposition("My Video", "mp4")).toBe(
      `attachment; filename="My_Video.mp4"; filename*=UTF-8''My%20Video.mp4`
    );
  });

  it("strips combining diacritics (accents)", () => {
    const result = buildContentDisposition("Résumé naïf", "mp3");
    expect(result).toContain('filename="Resume_naif.mp3"');
    expect(result).toContain("filename*=UTF-8''Resume%20naif.mp3");
  });

  it("keeps non-Latin titles in filename* and falls back to the extension in filename", () => {
    const result = buildContentDisposition("日本語", "mp4");
    expect(result).toContain('filename="mp4.mp4"');
    expect(result).toContain(`filename*=UTF-8''${encodeURIComponent("日本語.mp4")}`);
  });

  it("falls back to ext when title is empty", () => {
    expect(buildContentDisposition("", "mp4")).toBe(
      `attachment; filename="mp4.mp4"; filename*=UTF-8''mp4.mp4`
    );
  });

  it("never lets quotes or separators break the header", () => {
    const result = buildContentDisposition('A "B"; C/D (feat. E)', "mp4");
    const match = result.match(/filename="([^"]+)"/);
    expect(match?.[1]).toBe("A_B_C_D_(feat._E).mp4");
    expect(result).not.toMatch(/filename\*=[^;]* /);
  });
});

describe("cleanFiles", () => {
  let tmpDir: string;
  let file1: string;
  let file2: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sg-test-"));
    file1 = path.join(tmpDir, "a.txt");
    file2 = path.join(tmpDir, "b.txt");
    fs.writeFileSync(file1, "a");
    fs.writeFileSync(file2, "b");
  });

  afterEach(() => {
    if (fs.existsSync(tmpDir)) fs.rmSync(tmpDir, { recursive: true });
  });

  it("deletes existing files", () => {
    cleanFiles([file1, file2]);
    expect(fs.existsSync(file1)).toBe(false);
    expect(fs.existsSync(file2)).toBe(false);
  });

  it("does not throw for non-existent paths", () => {
    expect(() => cleanFiles([path.join(tmpDir, "ghost.txt")])).not.toThrow();
  });

  it("deletes only the files listed", () => {
    cleanFiles([file1]);
    expect(fs.existsSync(file1)).toBe(false);
    expect(fs.existsSync(file2)).toBe(true);
  });
});
