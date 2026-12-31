import { describe, expect, it } from "vitest";
import { runProcess } from "@/lib/run-process";

const node = process.execPath;

describe("runProcess", () => {
  it("resolves on exit code 0", async () => {
    await expect(
      runProcess(node, ["-e", ""], { label: "test", timeoutMs: 10_000 })
    ).resolves.toBeUndefined();
  });

  it("rejects with the process's stderr", async () => {
    const script = "console.error('ERROR: nope'); process.exit(3)";
    await expect(
      runProcess(node, ["-e", script], { label: "test", timeoutMs: 10_000 })
    ).rejects.toMatchObject({ message: "test failed (code 3)", stderr: "ERROR: nope\n" });
  });

  it("kills the process and its children on timeout", async () => {
    // The child keeps stderr open: "close" only fires if it was killed too
    const script = `
      require("child_process").spawn(process.execPath, ["-e", "setTimeout(()=>{},60000)"], { stdio: "inherit" });
      setTimeout(() => {}, 60000);
    `;
    await expect(
      runProcess(node, ["-e", script], { label: "test", timeoutMs: 500 })
    ).rejects.toThrow("timed out");
  });

  it("rejects when the binary is missing", async () => {
    await expect(runProcess("/nope", [], { label: "test", timeoutMs: 1000 })).rejects.toThrow(
      "ENOENT"
    );
  });
});
