/** Non-negative integer env var; unset, blank or invalid ("0.5", "1e3", "abc") falls back. */
export function intEnv(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw || !/^\d+$/.test(raw)) return fallback;
  const n = Number(raw);
  return Number.isSafeInteger(n) ? n : fallback;
}
