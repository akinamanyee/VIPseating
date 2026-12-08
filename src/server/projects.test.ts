import { describe, expect, it } from "vitest";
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

delete process.env.DATABASE_URL;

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
});
