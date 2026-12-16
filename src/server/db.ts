import { Pool } from "pg";

/**
 * Общий пул подключений к PostgreSQL. В dev Next.js перезагружает модули,
 * поэтому пул кладём в globalThis, чтобы не плодить подключения.
 */
const g = globalThis as unknown as { __aconitePool?: Pool };

export function hasDatabase(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export function db(): Pool {
  if (!g.__aconitePool) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL не задан (см. .env.example)");
    g.__aconitePool = new Pool({ connectionString: url, max: 5 });
  }
  return g.__aconitePool;
}

export async function closeDb(): Promise<void> {
  await g.__aconitePool?.end();
  g.__aconitePool = undefined;
}
