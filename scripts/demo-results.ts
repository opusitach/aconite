/**
 * Демо результатов F1: копирует квалификацию и гонку последнего Гран-при прошлого сезона
 * (с настоящими протоколами) на сегодня, чтобы посмотреть, как выглядят результаты.
 *
 *   npm run demo:results            — добавить (повторный запуск переносит на новый «сегодня»)
 *   npm run demo:results -- remove  — убрать
 *
 * Демо-события начинаются с «demo-», бот о них не пишет (ни дайджест, ни напоминания).
 */
import { closeDb, db } from "../src/server/db";
import { dayKey, zonedToUtc } from "../src/lib/time";

const SOURCE = "Демо";

async function remove() {
  const { rowCount } = await db().query("DELETE FROM events WHERE source = $1", [SOURCE]);
  console.log(rowCount ? `Демо убрано: ${rowCount} событий.` : "Демо-событий нет — убирать нечего.");
}

async function add() {
  // Последний этап с протоколами гонки и квалификации
  const { rows: last } = await db().query<{ round: string }>(
    `SELECT substring(id from '^(f1-\\d{4}-[a-z0-9_]+)-race$') AS round FROM events
     WHERE id ~ '^f1-\\d{4}-[a-z0-9_]+-race$' AND result IS NOT NULL ORDER BY starts_at DESC LIMIT 1`,
  );
  const round = last[0]?.round;
  if (!round) {
    console.log("В базе нет протоколов F1. Сначала npm run sync.");
    return;
  }

  // «Сегодня» — в часовом поясе того, кто последним открывал приложение
  const { rows: users } = await db().query<{ tz: string | null }>(
    "SELECT profile->>'tz' AS tz FROM users WHERE profile IS NOT NULL ORDER BY last_seen_at DESC NULLS LAST LIMIT 1",
  );
  const tz = users[0]?.tz || "Europe/Prague";
  const [y, mo, d] = dayKey(new Date(), tz).split("-").map(Number);

  const sessions = [
    { suffix: "quali", at: zonedToUtc(y, mo, d, 14, 0, tz) },
    { suffix: "race", at: zonedToUtc(y, mo, d, 17, 0, tz) },
  ];
  for (const s of sessions) {
    const src = `${round}-${s.suffix}`;
    const res = await db().query(
      `INSERT INTO events (id, source, external_id, sport, title, tournament, short_name, stage, participants,
         starts_at, duration_min, status, venue_city, venue_tz, segments, raw, i18n, result)
       SELECT 'demo-' || id, $2, 'demo/' || id, sport, title, tournament, short_name, 'демо: прошлый сезон', participants,
         $3, duration_min, status, venue_city, venue_tz, segments, NULL,
         i18n || jsonb_build_object('en', coalesce(i18n->'en', '{}') || '{"stage": "demo: last season"}'), result
       FROM events WHERE id = $1
       ON CONFLICT (source, external_id) DO UPDATE SET starts_at = EXCLUDED.starts_at, result = EXCLUDED.result,
         i18n = EXCLUDED.i18n, updated_at = now()`,
      [src, SOURCE, s.at],
    );
    console.log(res.rowCount ? `✔ ${src} → сегодня ${s.at.toISOString()}` : `✘ нет ${src}`);
  }
  console.log(`Готово (часовой пояс ${tz}). Открой «Сегодня». Убрать: npm run demo:results -- remove`);
}

(process.argv.includes("remove") ? remove() : add())
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => closeDb());
