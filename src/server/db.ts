import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

export type Query = <T = Record<string, unknown>>(text: string, params?: unknown[]) => Promise<T[]>;

function asQuery(run: (text: string, params: unknown[]) => Promise<unknown[]>): Query {
  return (async (text: string, params: unknown[] = []) => run(text, params)) as Query;
}

type PgPool = import("pg").Pool;
type PGlite = import("@electric-sql/pglite").PGlite;

const globalRef = globalThis as typeof globalThis & {
  __vipPgPool?: PgPool;
  __vipPglite?: Promise<PGlite>;
};

function databaseUrl(): string {
  return process.env.DATABASE_URL?.trim() ?? "";
}

function memoryAllowed(): boolean {
  return process.env.NODE_ENV !== "production";
}

export async function transaction<T>(fn: (query: Query) => Promise<T>): Promise<T> {
  if (typeof window !== "undefined") {
    throw new Error("The project store is server-only.");
  }
  const url = databaseUrl();
  if (url === "") {
    if (!memoryAllowed()) {
      throw new Error("database is not configured");
    }
    const pg = await localDatabase();
    return pg.transaction(async (tx) => fn(asQuery((text, params) => tx.query(text, params).then((result) => result.rows))));
  }
  const pool = await postgresPool(url);
  const client = await pool.connect();
  try {
    await client.query("begin");
    const result = await fn(asQuery((text, params) => client.query(text, params).then((result) => result.rows)));
    await client.query("commit");
    return result;
  } catch (error) {
    try {
      await client.query("rollback");
    } catch {
      // Keep the original error when the connection is already dead.
    }
    throw error;
  } finally {
    client.release();
  }
}

async function postgresPool(url: string): Promise<PgPool> {
  if (!globalRef.__vipPgPool) {
    const { Pool } = await import("pg");
    globalRef.__vipPgPool = new Pool({ connectionString: url, max: 5 });
  }
  return globalRef.__vipPgPool;
}

async function localDatabase(): Promise<PGlite> {
  globalRef.__vipPglite ??= startLocal().catch((error: unknown) => {
    globalRef.__vipPglite = undefined;
    throw error;
  });
  return globalRef.__vipPglite;
}

async function startLocal(): Promise<PGlite> {
  const { PGlite } = await import("@electric-sql/pglite");
  const db = new PGlite();
  await db.waitReady;
  await db.exec(
    "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
  );
  const dir = path.join(process.cwd(), "migrations");
  const files = (await readdir(dir).catch(() => [])).filter((file) => file.endsWith(".sql")).sort();
  const done = new Set((await db.query<{ name: string }>("select name from schema_migrations")).rows.map((row) => row.name));
  for (const file of files) {
    if (done.has(file)) continue;
    const sql = await readFile(path.join(dir, file), "utf8");
    await db.transaction(async (tx) => {
      await tx.exec(sql);
      await tx.query("insert into schema_migrations (name) values ($1)", [file]);
    });
  }
  return db;
}
