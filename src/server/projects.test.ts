import { describe, expect, it } from "vitest";
import { POST as mutateProject } from "../app/api/projects/[code]/route";
import { POST as createProjectRoute } from "../app/api/projects/route";
import { transaction } from "./db";
import {
  createProject,
  deleteProject,
  finishEditing,
  getProject,
  markCompleted,
  saveProject,
  startEditing,
  takeOver,
  undoCompleted,
} from "./projects";
import { CREATE_LIMIT, MUTATE_CODE_LIMIT, MUTATE_IP_LIMIT, resetRateLimits } from "./rateLimit";

delete process.env.DATABASE_URL;

function postJson(url: string, body: unknown, ip: string, token = ""): Request {
  const headers = new Headers({ "content-type": "application/json", "x-forwarded-for": ip });
  if (token) headers.set("x-lock-token", token);
  return new Request(url, { method: "POST", headers, body: JSON.stringify(body) });
}

async function storedOwnerFailures(code: string): Promise<number> {
  const rows = await transaction(async (query) =>
    query<{ failures: number | string }>(`select failures from owner_code_failures where project_code = $1`, [code]),
  );
  return Number(rows[0]?.failures ?? 0);
}

async function storedBucketHits(key: string): Promise<number> {
  const rows = await transaction(async (query) =>
    query<{ hits: number | string }>(`select hits from rate_limit_buckets where bucket_key = $1`, [key]),
  );
  return Number(rows[0]?.hits ?? 0);
}

describe("shared projects", () => {
  it("does not open a project for a wrong code", async () => {
    const missing = await getProject("ZZZZZZ", "");
    expect(missing.ok).toBe(false);
    if (missing.ok) return;
    expect(missing.error).toBe("not_found");
  }, 30000);

  it("lets one editor save, records who finished, and does not start the 5 days", async () => {
    const created = await createProject("晚宴", { guests: [] });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const code = created.data.code;
    const plan = created.data.project.plan;
    expect(plan).toMatchObject({ guests: [] });

    const locked = await startEditing(code, "陳主任", "");
    expect(locked.ok).toBe(true);
    if (!locked.ok) return;

    const blocked = await startEditing(code, "另一位", "");
    expect(blocked.ok).toBe(false);
    if (blocked.ok) return;
    expect(blocked.error).toBe("locked");

    const rejected = await saveProject(code, "not-the-token", "晚宴", plan);
    expect(rejected.ok).toBe(false);

    const saved = await saveProject(code, locked.data.token, "晚宴", plan);
    expect(saved.ok).toBe(true);

    const finished = await finishEditing(code, locked.data.token);
    expect(finished.ok).toBe(true);
    if (!finished.ok) return;
    expect(finished.data.completedAt).toBeNull();
    expect(finished.data.purgeAt).toBeNull();
    expect(finished.data.lock).toBeNull();
    expect(finished.data.events.some((event) => event.kind === "finished" && event.name === "陳主任")).toBe(true);
  }, 30000);

  it("undo keeps a completed project, and the purge time removes it", async () => {
    const created = await createProject("完成測試", undefined);
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const code = created.data.code;
    const ownerCode = created.data.ownerCode;

    const rejected = await markCompleted(code, code, "老闆");
    expect(rejected.ok).toBe(false);

    const marked = await markCompleted(code, ownerCode, "老闆");
    expect(marked.ok).toBe(true);
    if (!marked.ok) return;
    expect(marked.data.purgeAt).not.toBeNull();
    expect(marked.data.completedAt).not.toBeNull();
    expect(marked.data.events.some((event) => event.kind === "completed" && event.name === "老闆")).toBe(true);

    const undone = await undoCompleted(code, ownerCode, "老闆");
    expect(undone.ok).toBe(true);
    if (!undone.ok) return;
    expect(undone.data.purgeAt).toBeNull();
    expect(undone.data.completedAt).toBeNull();

    await markCompleted(code, ownerCode, "老闆");
    await transaction(async (query) => {
      await query(`update projects set purge_at = now() - interval '1 minute' where code = $1`, [code]);
    });
    const gone = await getProject(code, "");
    expect(gone.ok).toBe(false);
  }, 30000);

  it("refuses takeover and delete without the owner code", async () => {
    const created = await createProject("鎖", undefined);
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const code = created.data.code;
    const started = await startEditing(code, "陳主任", "");
    expect(started.ok).toBe(true);
    const hijack = await takeOver(code, "外人", code);
    expect(hijack.ok).toBe(false);
    const removed = await deleteProject(code, code);
    expect(removed.ok).toBe(false);
    const taken = await takeOver(code, "老闆", created.data.ownerCode);
    expect(taken.ok).toBe(true);
  }, 30000);

  it("refuses project creation past the per-IP limit", async () => {
    expect(CREATE_LIMIT).toBeGreaterThanOrEqual(4);
    expect(CREATE_LIMIT).toBeLessThan(30);
    const ip = "203.0.113.10";
    let accepted = 0;
    let refused: Response | null = null;
    for (let i = 0; i < CREATE_LIMIT + 2; i += 1) {
      const response = await createProjectRoute(postJson("http://localhost/api/projects", { name: `場次 ${i}` }, ip));
      if (response.status === 429) {
        refused = response;
        break;
      }
      expect(response.status).toBe(201);
      accepted += 1;
    }
    expect(accepted).toBe(CREATE_LIMIT);
    expect(refused).not.toBeNull();
    if (!refused) return;
    expect(refused.status).toBe(429);
    expect(await refused.json()).toEqual({ error: "limited" });
    expect(refused.headers.get("retry-after")).toBe("60");

    const bucket = `create:${ip}`;
    const hits = await storedBucketHits(bucket);
    expect(hits).toBeGreaterThanOrEqual(CREATE_LIMIT);
    resetRateLimits();
    const again = await createProjectRoute(postJson("http://localhost/api/projects", { name: "再一場" }, ip));
    expect(again.status).toBe(429);
    expect(await again.json()).toEqual({ error: "limited" });
    expect(await storedBucketHits(bucket)).toBe(hits);
  }, 30000);

  it("refuses a mutation past the limit and still saves under it", async () => {
    expect(MUTATE_CODE_LIMIT).toBeGreaterThan(60);
    expect(MUTATE_IP_LIMIT).toBeGreaterThanOrEqual(MUTATE_CODE_LIMIT);
    const created = await createProject("編輯上限", { guests: [] });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const code = created.data.code;
    const locked = await startEditing(code, "陳主任", "");
    expect(locked.ok).toBe(true);
    if (!locked.ok) return;

    const ip = "203.0.113.20";
    const context = { params: Promise.resolve({ code }) };
    const saved = await mutateProject(
      postJson(
        `http://localhost/api/projects/${code}`,
        { action: "save", name: "編輯上限", plan: created.data.project.plan },
        ip,
        locked.data.token,
      ),
      context,
    );
    expect(saved.status).toBe(200);

    let accepted = 1;
    let refused: Response | null = null;
    for (let i = 0; i < MUTATE_CODE_LIMIT + 2; i += 1) {
      const response = await mutateProject(postJson(`http://localhost/api/projects/${code}`, { action: "lock" }, ip), context);
      if (response.status === 429) {
        refused = response;
        break;
      }
      expect(response.status).toBe(400);
      accepted += 1;
    }
    expect(accepted).toBe(MUTATE_CODE_LIMIT);
    expect(refused).not.toBeNull();
    if (!refused) return;
    expect(await refused.json()).toEqual({ error: "limited" });

    const codeBucket = `mutate:${ip}:${code}`;
    const ipBucket = `mutate:${ip}`;
    const codeHits = await storedBucketHits(codeBucket);
    const ipHits = await storedBucketHits(ipBucket);
    expect(codeHits).toBeGreaterThanOrEqual(MUTATE_CODE_LIMIT);
    expect(ipHits).toBeGreaterThanOrEqual(1);
    expect(ipHits).toBeLessThanOrEqual(MUTATE_IP_LIMIT);
    resetRateLimits();
    const again = await mutateProject(postJson(`http://localhost/api/projects/${code}`, { action: "lock" }, ip), context);
    expect(again.status).toBe(429);
    expect(await again.json()).toEqual({ error: "limited" });
    expect(await storedBucketHits(codeBucket)).toBe(codeHits);
    expect(await storedBucketHits(ipBucket)).toBe(ipHits);
  }, 30000);

  it("keeps owner-code failures in the database after the memory limiter is cleared", async () => {
    const created = await createProject("限次", undefined);
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const code = created.data.code;
    const ownerCode = created.data.ownerCode;

    for (let i = 0; i < 4; i += 1) {
      const failed = await takeOver(code, "外人", "nope");
      expect(failed.ok).toBe(false);
      if (failed.ok) return;
      expect(failed.error).toBe("bad_code");
    }

    const allowed = await takeOver(code, "老闆", ownerCode);
    expect(allowed.ok).toBe(true);
    expect(await storedOwnerFailures(code)).toBe(4);

    for (let i = 0; i < 4; i += 1) {
      const failed = await takeOver(code, "外人", "nope");
      expect(failed.ok).toBe(false);
      if (failed.ok) return;
      expect(failed.error).toBe("bad_code");
    }
    expect(await storedOwnerFailures(code)).toBe(8);

    resetRateLimits();
    const blocked = await takeOver(code, "老闆", ownerCode);
    expect(blocked.ok).toBe(false);
    if (blocked.ok) return;
    expect(blocked.error).toBe("bad_code");
    expect(await storedOwnerFailures(code)).toBe(8);
  }, 30000);
});
