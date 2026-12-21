import * as fs from "node:fs";
import * as os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  _resetPreparedFiles,
  type FileSpec,
  getPreparedFile,
  PREPARED_TTL_MS,
  prepareFile,
  respondWithFile,
} from "@/lib/file-response";

describe("file-response", () => {
  let dir: string;
  let spec: FileSpec;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "file-response-"));
    const p = path.join(dir, "a.mp3");
    fs.writeFileSync(p, "hello");
    spec = { path: p, title: "Song", ext: "mp3", contentType: "audio/mpeg", deleteAfter: true };
  });

  afterEach(() => {
    _resetPreparedFiles();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("streams the file directly without prepare=1", async () => {
    const res = respondWithFile(new Request("http://x/api/download/audio?url=u"), {
      ...spec,
      deleteAfter: false,
    });
    expect(res.headers.get("content-length")).toBe("5");
    expect(res.headers.get("content-type")).toBe("audio/mpeg");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("content-disposition")).toContain('filename="Song.mp3"');
    expect(await res.text()).toBe("hello");
  });

  it("returns a download link with prepare=1", async () => {
    const res = respondWithFile(new Request("http://x/api/download/audio?url=u&prepare=1"), spec);
    const body = (await res.json()) as { downloadUrl: string };
    const token = new URL(body.downloadUrl, "http://x").searchParams.get("token") ?? "";
    expect(body.downloadUrl).toMatch(/^\/api\/download\/file\?token=[0-9a-f-]{36}$/);
    expect(getPreparedFile(token)?.path).toBe(spec.path);
    expect(fs.existsSync(spec.path)).toBe(true);
  });

  it("expires links and deletes temp files", () => {
    const now = 1_000_000;
    const token = prepareFile(spec, now);
    expect(getPreparedFile(token, now + PREPARED_TTL_MS - 1)).not.toBeNull();
    expect(getPreparedFile(token, now + PREPARED_TTL_MS)).toBeNull();
    expect(fs.existsSync(spec.path)).toBe(false);
  });

  it("keeps cached files when their link expires", () => {
    const now = 1_000_000;
    const token = prepareFile({ ...spec, deleteAfter: false }, now);
    expect(getPreparedFile(token, now + PREPARED_TTL_MS)).toBeNull();
    expect(fs.existsSync(spec.path)).toBe(true);
  });

  it("rejects unknown tokens", () => {
    expect(getPreparedFile("nope")).toBeNull();
  });
});
