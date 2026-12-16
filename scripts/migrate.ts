/**
 * Применяет SQL-миграции из db/migrations по порядку имён.
 * Каждая миграция — в своей транзакции; применённые записываются в schema_migrations.
 * Запуск: npm run db:migrate
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { closeDb, db } from "../src/server/db";

const DIR = join(process.cwd(), "db", "migrations");

async function main() {
  const pool = db();
  await pool.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now()
  )`);
  const done = new Set(
    (await pool.query<{ name: string }>("SELECT name FROM schema_migrations")).rows.map((r) => r.name),
  );

  const files = readdirSync(DIR).filter((f) => f.endsWith(".sql")).sort();
  let applied = 0;
  for (const file of files) {
    if (done.has(file)) continue;
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(readFileSync(join(DIR, file), "utf8"));
      await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [file]);
      await client.query("COMMIT");
      console.log(`✔ ${file}`);
      applied++;
    } catch (err) {
      await client.query("ROLLBACK");
      console.error(`✘ ${file}`);
      throw err;
    } finally {
      client.release();
    }
  }
  console.log(applied ? `Применено миграций: ${applied}` : "Новых миграций нет");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(closeDb);
