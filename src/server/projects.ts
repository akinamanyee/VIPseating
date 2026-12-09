import { initialState, sanitizeState } from "../plan";
import { isShareCode, makeShareCode, normalizeShareCode } from "../shareCode";
import type { EventKind, ProjectDetail, ProjectEvent, ProjectSummary } from "../projectTypes";
import { transaction, type Query } from "./db";
import { hashOwnerCode, makeOwnerCode, ownerCodeMatches } from "./ownerCode";
import { allow } from "./rateLimit";

const PLAN_LIMIT = 1_000_000;
const NAME_LIMIT = 80;
const EDITOR_LIMIT = 40;

export type StoreFailure = { ok: false; error: "not_found" | "locked" | "bad_code" | "name_required" | "too_large"; holder?: string };
export type StoreSuccess<T> = { ok: true; data: T };
export type StoreResult<T> = StoreSuccess<T> | StoreFailure;

function cleanText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001f]/g, "").trim().slice(0, max);
}

function iso(value: unknown): string | null {
  if (value == null) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

function asPlan(value: unknown): unknown {
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as unknown;
    } catch {
      return null;
    }
  }
  return value;
}

function planJson(value: unknown): { ok: true; json: string; state: ReturnType<typeof sanitizeState> } | { ok: false } {
  const state = sanitizeState(value ?? initialState());
  const json = JSON.stringify(state);
  if (json.length > PLAN_LIMIT) return { ok: false };
  return { ok: true, json, state };
}

async function housekeep(query: Query): Promise<void> {
  await query(`delete from projects where purge_at is not null and purge_at <= now()`);
  await query(`
    with expired as (
      update projects
      set lock_name = null, lock_token = null, lock_heartbeat_at = null
      where lock_token is not null
        and (lock_heartbeat_at is null or lock_heartbeat_at < now() - interval '30 minutes')
      returning code, lock_name
    )
    insert into project_events (project_code, kind, actor_name)
    select code, 'abandoned', lock_name from expired
    where lock_name is not null and lock_name <> ''
  `);
}

function codeOf(raw: string): string | null {
  const code = normalizeShareCode(raw);
  return isShareCode(code) ? code : null;
}

async function eventsFor(query: Query, code: string): Promise<ProjectEvent[]> {
  const rows = await query<{ kind: string; actor_name: string; at: unknown }>(
    `select kind, actor_name, at from project_events where project_code = $1 order by at desc, id desc limit 40`,
    [code],
  );
  return rows.flatMap((row) => {
    const at = iso(row.at);
    if (!at) return [];
    const kind = row.kind;
    if (kind !== "started" && kind !== "finished" && kind !== "abandoned" && kind !== "takeover" && kind !== "completed" && kind !== "undo") {
      return [];
    }
    return [{ kind, name: row.actor_name, at }];
  });
}

async function readDetail(query: Query, code: string, token: string): Promise<ProjectDetail | null> {
  const rows = await query<{
    code: string;
    name: string;
    plan: unknown;
    updated_at: unknown;
    lock_name: string | null;
    lock_token: string | null;
    completed_at: unknown;
    completed_by: string | null;
    purge_at: unknown;
  }>(
    `select code, name, plan, updated_at, lock_name, lock_token, completed_at, completed_by, purge_at from projects where code = $1`,
    [code],
  );
  const row = rows[0];
  if (!row) return null;
  const events = await eventsFor(query, code);
  return {
    code: row.code,
    name: row.name,
    plan: sanitizeState(asPlan(row.plan)),
    updatedAt: iso(row.updated_at) ?? new Date().toISOString(),
    lock: row.lock_token && row.lock_name ? { name: row.lock_name, mine: token !== "" && row.lock_token === token } : null,
    events,
    completedAt: iso(row.completed_at),
    completedBy: row.completed_by,
    purgeAt: iso(row.purge_at),
  };
}

export async function createProject(nameInput: unknown, planInput: unknown): Promise<StoreResult<{ code: string; ownerCode: string; project: ProjectDetail }>> {
  const name = cleanText(nameInput, NAME_LIMIT);
  if (!name) return { ok: false, error: "name_required" };
  const packed = planJson(planInput ?? initialState());
  if (!packed.ok) return { ok: false, error: "too_large" };
  return transaction(async (query) => {
    await housekeep(query);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const code = makeShareCode();
      const ownerCode = makeOwnerCode();
      const inserted = await query<{ code: string }>(
        `insert into projects (code, name, plan, owner_hash) values ($1, $2, $3::jsonb, $4) on conflict (code) do nothing returning code`,
        [code, name, packed.json, hashOwnerCode(ownerCode)],
      );
      if (!inserted[0]) continue;
      const project = await readDetail(query, code, "");
      if (!project) return { ok: false, error: "not_found" as const };
      return { ok: true as const, data: { code, ownerCode, project } };
    }
    throw new Error("could not allocate a code");
  });
}

export async function listProjects(codes: string[]): Promise<ProjectSummary[]> {
  const unique = [...new Set(codes.map(normalizeShareCode).filter(isShareCode))].slice(0, 50);
  if (unique.length === 0) return [];
  return transaction(async (query) => {
    await housekeep(query);
    const rows = await query<{
      code: string;
      name: string;
      updated_at: unknown;
      lock_name: string | null;
      completed_at: unknown;
      purge_at: unknown;
    }>(
      `select code, name, updated_at, lock_name, completed_at, purge_at from projects where code = any($1::text[])`,
      [unique],
    );
    const summaries: ProjectSummary[] = [];
    for (const row of rows) {
      const finishedRows = await query<{ actor_name: string; at: unknown }>(
        `select actor_name, at from project_events where project_code = $1 and kind = 'finished' order by at desc, id desc limit 1`,
        [row.code],
      );
      const finishedAt = iso(finishedRows[0]?.at);
      summaries.push({
        code: row.code,
        name: row.name,
        updatedAt: iso(row.updated_at) ?? new Date().toISOString(),
        lockName: row.lock_name,
        finished: finishedAt ? { name: finishedRows[0].actor_name, at: finishedAt } : null,
        completedAt: iso(row.completed_at),
        purgeAt: iso(row.purge_at),
      });
    }
    return summaries;
  });
}

export async function getProject(rawCode: string, token: string, caller = ""): Promise<StoreResult<ProjectDetail>> {
  const code = codeOf(rawCode);
  if (!code) return { ok: false, error: "not_found" };
  if (caller && !allow(`read:${caller}`, 30, 60_000)) return { ok: false, error: "not_found" };
  return transaction(async (query) => {
    await housekeep(query);
    const project = await readDetail(query, code, token);
    if (!project) return { ok: false, error: "not_found" };
    return { ok: true, data: project };
  });
}

export async function saveProject(rawCode: string, token: string, nameInput: unknown, planInput: unknown): Promise<StoreResult<ProjectDetail>> {
  const code = codeOf(rawCode);
  if (!code || !token) return { ok: false, error: "not_found" };
  const packed = planJson(planInput);
  if (!packed.ok) return { ok: false, error: "too_large" };
  const name = cleanText(nameInput, NAME_LIMIT);
  return transaction(async (query) => {
    await housekeep(query);
    const updated = await query<{ code: string }>(
      `update projects
       set plan = $3::jsonb,
           name = case when $4 = '' then name else $4 end,
           updated_at = now(),
           lock_heartbeat_at = now()
       where code = $1 and lock_token = $2
       returning code`,
      [code, token, packed.json, name],
    );
    if (!updated[0]) {
      const holder = await lockHolder(query, code);
      if (holder === undefined) return { ok: false, error: "not_found" };
      return { ok: false, error: "locked", holder };
    }
    const project = await readDetail(query, code, token);
    if (!project) return { ok: false, error: "not_found" };
    return { ok: true, data: project };
  });
}

async function lockHolder(query: Query, code: string): Promise<string | undefined> {
  const rows = await query<{ lock_name: string | null }>(`select lock_name from projects where code = $1`, [code]);
  if (!rows[0]) return undefined;
  return rows[0].lock_name ?? "";
}

export async function startEditing(rawCode: string, nameInput: unknown, previousToken: string): Promise<StoreResult<{ token: string; project: ProjectDetail }>> {
  const code = codeOf(rawCode);
  const name = cleanText(nameInput, EDITOR_LIMIT);
  if (!code) return { ok: false, error: "not_found" };
  if (!name) return { ok: false, error: "name_required" };
  const token = makeShareCode() + makeShareCode();
  return transaction(async (query) => {
    await housekeep(query);
    const updated = await query<{ previous_token: string | null; previous_heartbeat: unknown }>(
      `with old as (
         select code, lock_token, lock_heartbeat_at from projects where code = $1
       ),
       updated as (
         update projects p
         set lock_name = $2, lock_token = $3, lock_heartbeat_at = now()
         from old
         where p.code = old.code
           and (
             old.lock_token is null
             or old.lock_heartbeat_at is null
             or old.lock_heartbeat_at < now() - interval '30 minutes'
             or old.lock_token = $4
           )
         returning old.lock_token as previous_token, old.lock_heartbeat_at as previous_heartbeat
       )
       select previous_token, previous_heartbeat from updated`,
      [code, name, token, previousToken],
    );
    if (!updated[0]) {
      const holder = await lockHolder(query, code);
      if (holder === undefined) return { ok: false, error: "not_found" };
      return { ok: false, error: "locked", holder };
    }
    const refreshed = updated[0].previous_token && updated[0].previous_token === previousToken;
    if (!refreshed) {
      await addEvent(query, code, "started", name);
    }
    const project = await readDetail(query, code, token);
    if (!project) return { ok: false, error: "not_found" };
    return { ok: true, data: { token, project } };
  });
}

export async function finishEditing(rawCode: string, token: string): Promise<StoreResult<ProjectDetail>> {
  const code = codeOf(rawCode);
  if (!code || !token) return { ok: false, error: "not_found" };
  return transaction(async (query) => {
    await housekeep(query);
    const released = await query<{ lock_name: string }>(
      `with old as (
         select code, lock_name from projects where code = $1 and lock_token = $2
       )
       update projects p
       set lock_name = null, lock_token = null, lock_heartbeat_at = null, updated_at = now()
       from old
       where p.code = old.code
       returning old.lock_name as lock_name`,
      [code, token],
    );
    if (!released[0]) {
      const holder = await lockHolder(query, code);
      if (holder === undefined) return { ok: false, error: "not_found" };
      return { ok: false, error: "locked", holder };
    }
    await addEvent(query, code, "finished", released[0].lock_name || "");
    const project = await readDetail(query, code, "");
    if (!project) return { ok: false, error: "not_found" };
    return { ok: true, data: project };
  });
}

export async function takeOver(rawCode: string, nameInput: unknown, ownerCode: unknown): Promise<StoreResult<{ token: string; project: ProjectDetail }>> {
  const code = codeOf(rawCode);
  const name = cleanText(nameInput, EDITOR_LIMIT);
  if (!code) return { ok: false, error: "not_found" };
  if (!name) return { ok: false, error: "name_required" };
  const token = makeShareCode() + makeShareCode();
  return transaction(async (query) => {
    await housekeep(query);
    const allowed = await requireOwner(query, code, ownerCode);
    if (!allowed.ok) return allowed;
    const previous = await query<{ lock_name: string | null; lock_token: string | null }>(
      `select lock_name, lock_token from projects where code = $1`,
      [code],
    );
    if (!previous[0]) return { ok: false, error: "not_found" };
    await query(
      `update projects set lock_name = $2, lock_token = $3, lock_heartbeat_at = now() where code = $1`,
      [code, name, token],
    );
    const kind: EventKind = previous[0].lock_token ? "takeover" : "started";
    await addEvent(query, code, kind, name);
    const project = await readDetail(query, code, token);
    if (!project) return { ok: false, error: "not_found" };
    return { ok: true, data: { token, project } };
  });
}

export async function rotateCode(rawCode: string, confirm: unknown, token: string): Promise<StoreResult<{ code: string; project: ProjectDetail }>> {
  const code = codeOf(rawCode);
  if (!code) return { ok: false, error: "not_found" };
  return transaction(async (query) => {
    await housekeep(query);
    const allowed = await requireOwner(query, code, confirm);
    if (!allowed.ok) return allowed;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const next = makeShareCode();
      const updated = await query<{ code: string }>(
        `update projects set code = $2, updated_at = now() where code = $1 and not exists (select 1 from projects where code = $2) returning code`,
        [code, next],
      );
      if (!updated[0]) continue;
      const project = await readDetail(query, next, token);
      if (!project) return { ok: false, error: "not_found" as const };
      return { ok: true as const, data: { code: next, project } };
    }
    throw new Error("could not allocate a code");
  });
}

export async function deleteProject(rawCode: string, confirm: unknown): Promise<StoreResult<{ deleted: true }>> {
  const code = codeOf(rawCode);
  if (!code) return { ok: false, error: "not_found" };
  return transaction(async (query) => {
    await housekeep(query);
    const allowed = await requireOwner(query, code, confirm);
    if (!allowed.ok) return allowed;
    const removed = await query<{ code: string }>(`delete from projects where code = $1 returning code`, [code]);
    if (!removed[0]) return { ok: false, error: "not_found" };
    return { ok: true, data: { deleted: true as const } };
  });
}

export async function markCompleted(rawCode: string, confirm: unknown, nameInput: unknown): Promise<StoreResult<ProjectDetail>> {
  const code = codeOf(rawCode);
  const name = cleanText(nameInput, EDITOR_LIMIT);
  if (!code) return { ok: false, error: "not_found" };
  if (!name) return { ok: false, error: "name_required" };
  return transaction(async (query) => {
    await housekeep(query);
    const allowed = await requireOwner(query, code, confirm);
    if (!allowed.ok) return allowed;
    const marked = await query<{ code: string }>(
      `update projects
       set completed_at = now(), completed_by = $2, purge_at = now() + interval '5 days'
       where code = $1 and completed_at is null
       returning code`,
      [code, name],
    );
    if (marked[0]) await addEvent(query, code, "completed", name);
    const project = await readDetail(query, code, "");
    if (!project) return { ok: false, error: "not_found" };
    return { ok: true, data: project };
  });
}

export async function undoCompleted(rawCode: string, confirm: unknown, nameInput: unknown): Promise<StoreResult<ProjectDetail>> {
  const code = codeOf(rawCode);
  const name = cleanText(nameInput, EDITOR_LIMIT);
  if (!code) return { ok: false, error: "not_found" };
  if (!name) return { ok: false, error: "name_required" };
  return transaction(async (query) => {
    await housekeep(query);
    const allowed = await requireOwner(query, code, confirm);
    if (!allowed.ok) return allowed;
    const cleared = await query<{ code: string }>(
      `update projects
       set completed_at = null, completed_by = null, purge_at = null
       where code = $1 and completed_at is not null
       returning code`,
      [code],
    );
    if (cleared[0]) await addEvent(query, code, "undo", name);
    const project = await readDetail(query, code, "");
    if (!project) return { ok: false, error: "not_found" };
    return { ok: true, data: project };
  });
}

const OWNER_FAILURE_LIMIT = 8;
const OWNER_FAILURE_WINDOW_SECONDS = 15 * 60;

async function ownerFailureCount(query: Query, code: string): Promise<number> {
  const rows = await query<{ failures: number | string }>(
    `select failures from owner_code_failures
     where project_code = $1
       and window_start > now() - ($2::int * interval '1 second')`,
    [code, OWNER_FAILURE_WINDOW_SECONDS],
  );
  return Number(rows[0]?.failures ?? 0);
}

async function recordOwnerFailure(query: Query, code: string): Promise<void> {
  await query(
    `insert into owner_code_failures (project_code, failures, window_start)
     values ($1, 1, now())
     on conflict (project_code) do update
     set failures = case
           when owner_code_failures.window_start <= now() - ($2::int * interval '1 second') then 1
           else owner_code_failures.failures + 1
         end,
         window_start = case
           when owner_code_failures.window_start <= now() - ($2::int * interval '1 second') then now()
           else owner_code_failures.window_start
         end`,
    [code, OWNER_FAILURE_WINDOW_SECONDS],
  );
}

async function requireOwner(query: Query, code: string, confirm: unknown): Promise<{ ok: true } | StoreFailure> {
  if ((await ownerFailureCount(query, code)) >= OWNER_FAILURE_LIMIT) return { ok: false, error: "bad_code" };
  const rows = await query<{ owner_hash: string | null }>(`select owner_hash from projects where code = $1`, [code]);
  if (!rows[0]) return { ok: false, error: "not_found" };
  if (!ownerCodeMatches(confirm, rows[0].owner_hash)) {
    await recordOwnerFailure(query, code);
    return { ok: false, error: "bad_code" };
  }
  return { ok: true };
}

async function addEvent(query: Query, code: string, kind: EventKind, name: string): Promise<void> {
  await query(`insert into project_events (project_code, kind, actor_name) values ($1, $2, $3)`, [code, kind, name || "—"]);
}
