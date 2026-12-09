import { NextResponse } from "next/server";
import type { StoreFailure } from "../../../server/projects";

export function json(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "cache-control": "private, no-store" },
  });
}

export function fail(result: StoreFailure) {
  const status = result.error === "locked" ? 409 : result.error === "not_found" ? 404 : 400;
  return json({ error: result.error, holder: result.holder ?? "" }, status);
}

export function limited() {
  return NextResponse.json(
    { error: "limited" },
    {
      status: 429,
      headers: {
        "cache-control": "private, no-store",
        "retry-after": "60",
      },
    },
  );
}

export function unavailable(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  if (/postgres:\/\//i.test(message) || message.includes("DATABASE_URL")) {
    console.error("project store failed");
  } else {
    console.error("project store failed", message || "unknown");
  }
  return json({ error: "unavailable" }, 503);
}

export async function fromBody(request: Request): Promise<Record<string, unknown> | Response> {
  try {
    const body = (await request.json()) as unknown;
    if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "bad_code" }, 400);
    return body as Record<string, unknown>;
  } catch {
    return json({ error: "bad_code" }, 400);
  }
}

export function lockToken(request: Request): string {
  const token = request.headers.get("x-lock-token") ?? "";
  return token.length > 120 ? "" : token;
}
