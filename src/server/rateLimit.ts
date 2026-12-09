import { transaction } from "./db";

export const CREATE_LIMIT = 5;
export const CREATE_WINDOW_MS = 60_000;

export const MUTATE_CODE_LIMIT = 120;
export const MUTATE_IP_LIMIT = 600;
export const MUTATE_WINDOW_MS = 60_000;

type SharedCheck = { key: string; limit: number; windowMs: number };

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

export function resetRateLimits(): void {
  buckets.clear();
}

function windowSeconds(windowMs: number): number {
  return Math.max(1, Math.ceil(windowMs / 1000));
}

export async function allowShared(checks: SharedCheck[]): Promise<boolean> {
  const ordered = [...checks].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return transaction(async (query) => {
    for (const check of ordered) {
      const rows = await query<{ hits: number | string }>(
        `select hits from rate_limit_buckets
         where bucket_key = $1
           and window_start > now() - ($2::int * interval '1 second')
         for update`,
        [check.key, windowSeconds(check.windowMs)],
      );
      if (Number(rows[0]?.hits ?? 0) >= check.limit) return false;
    }
    for (const check of ordered) {
      await query(
        `insert into rate_limit_buckets (bucket_key, hits, window_start)
         values ($1, 1, now())
         on conflict (bucket_key) do update
         set hits = case
               when rate_limit_buckets.window_start <= now() - ($2::int * interval '1 second') then 1
               else rate_limit_buckets.hits + 1
             end,
             window_start = case
               when rate_limit_buckets.window_start <= now() - ($2::int * interval '1 second') then now()
               else rate_limit_buckets.window_start
             end`,
        [check.key, windowSeconds(check.windowMs)],
      );
    }
    return true;
  });
}

export function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for") ?? "";
  const ip = forwarded.split(",")[0]?.trim() || "local";
  return ip.slice(0, 80);
}
