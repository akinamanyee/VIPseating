export const CREATE_LIMIT = 5;
export const CREATE_WINDOW_MS = 60_000;

export const MUTATE_CODE_LIMIT = 120;
export const MUTATE_IP_LIMIT = 600;
export const MUTATE_WINDOW_MS = 60_000;

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

function bucket(key: string, windowMs: number): Bucket {
  const now = Date.now();
  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    const fresh = { count: 0, resetAt: now + windowMs };
    buckets.set(key, fresh);
    return fresh;
  }
  return current;
}

export function overLimit(key: string, limit: number, windowMs: number): boolean {
  return bucket(key, windowMs).count >= limit;
}

export function noteFailure(key: string, windowMs: number): void {
  bucket(key, windowMs).count += 1;
}

export function allow(key: string, limit: number, windowMs: number): boolean {
  if (overLimit(key, limit, windowMs)) return false;
  noteFailure(key, windowMs);
  return true;
}

export function allowAll(checks: { key: string; limit: number; windowMs: number }[]): boolean {
  if (checks.some((check) => overLimit(check.key, check.limit, check.windowMs))) return false;
  for (const check of checks) noteFailure(check.key, check.windowMs);
  return true;
}

export function resetRateLimits(): void {
  buckets.clear();
}

export function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for") ?? "";
  const ip = forwarded.split(",")[0]?.trim() || "local";
  return ip.slice(0, 80);
}
