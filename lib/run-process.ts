import { spawn } from "node:child_process";
import { getLog } from "@/lib/request-context";

const MAX_STDERR_LINES = 200;

export class ProcessError extends Error {
  constructor(
    message: string,
    readonly stderr: string
  ) {
    super(message);
    this.name = "ProcessError";
  }
}

/**
 * Runs a command to its end. Settles only once the process is gone, so callers can delete
 * its files or free a download slot safely. A timeout kills the whole process group:
 * yt-dlp spawns ffmpeg, which would otherwise outlive it.
 */
export function runProcess(
  bin: string,
  args: string[],
  opts: { label: string; timeoutMs: number }
): Promise<void> {
  const log = getLog(opts.label);
  const startTime = Date.now();

  return new Promise((resolve, reject) => {
    const ownGroup = process.platform !== "win32";
    const proc = spawn(bin, args, {
      detached: ownGroup,
      stdio: ["ignore", "ignore", "pipe"],
    });

    let stderr = "";
    proc.stderr.setEncoding("utf8");
    proc.stderr.on("data", (chunk: string) => {
      stderr = (stderr + chunk).split("\n").slice(-MAX_STDERR_LINES).join("\n");
    });

    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      try {
        if (ownGroup && proc.pid) process.kill(-proc.pid, "SIGKILL");
        else proc.kill("SIGKILL");
      } catch {
        // already gone
      }
    }, opts.timeoutMs);

    proc.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    proc.on("close", (code, signal) => {
      clearTimeout(timer);
      const durationMs = Date.now() - startTime;
      if (code === 0 && !timedOut) {
        for (const line of stderr.split("\n")) {
          if (/^WARNING:/.test(line)) log.warn({ raw: line }, `${opts.label} warning`);
        }
        log.info({ durationMs }, `${opts.label} complete`);
        resolve();
        return;
      }
      const message = timedOut
        ? `${opts.label} timed out after ${opts.timeoutMs / 1000}s`
        : `${opts.label} failed (${code !== null ? `code ${code}` : signal})`;
      log.error(
        { exitCode: code, signal, durationMs, stderr: stderr.trim().split("\n").slice(-5) },
        message
      );
      reject(new ProcessError(message, stderr));
    });
  });
}
