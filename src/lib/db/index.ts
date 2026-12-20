import "server-only";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

/**
 * Database access.
 *
 * - Production and Vercel previews: Neon Postgres over WebSockets (supports
 *   transactions), from `DATABASE_URL`. Each preview deploy gets its own Neon
 *   branch through the Vercel integration.
 * - Local development without `DATABASE_URL`: an embedded Postgres (PGlite)
 *   stored in `.data/`, migrated and seeded with the sample family on first
 *   start. Anyone can clone the repo and run `npm run dev` with no setup.
 */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

const g = globalThis as unknown as { __fam3Db?: Promise<Db> };

export function getDb(): Promise<Db> {
  g.__fam3Db ??= connect().catch((e) => {
    g.__fam3Db = undefined; // let the next request retry instead of caching the failure
    throw e;
  });
  return g.__fam3Db;
}

async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { Pool } = await import("@neondatabase/serverless");
    const { drizzle } = await import("drizzle-orm/neon-serverless");
    return drizzle({ client: new Pool({ connectionString: url }), schema }) as unknown as Db;
  }
  if (process.env.NODE_ENV === "production" && !process.env.FAM3_ALLOW_EMBEDDED_DB) {
    throw new Error("DATABASE_URL is not set. Connect a Neon database in the Vercel project settings.");
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const dir = process.env.FAM3_PGLITE_DIR ?? "./.data/pglite";
  if (!dir.includes("://")) (await import("node:fs")).mkdirSync(dir, { recursive: true });
  const client = new PGlite(dir);
  const db = drizzle({ client, schema });
  await migrate(db, { migrationsFolder: "./drizzle" });
  const { seedDemo } = await import("./seed");
  await seedDemo(db as unknown as Db);
  return db as unknown as Db;
}

export { schema };
