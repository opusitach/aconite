import { SPORTS } from "@/lib/catalog";
import { f1PickById } from "@/lib/f1-grid";
import type { Stats } from "@/lib/stats";
import { addDays, dayKey, isValidTimezone } from "@/lib/time";
import type { SportId } from "@/lib/types";
import { db } from "./db";
import { getTeams } from "./teams-repo";

/** Сколько дней на графике */
const DAYS = 14;
const TOP_TEAMS = 5;

/** Telegram ID владельца бота (OWNER_TELEGRAM_ID). Не задан — статистику не видит никто */
export function ownerId(): number | null {
  const id = Number(process.env.OWNER_TELEGRAM_ID?.trim());
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export const isOwner = (telegramId: number) => telegramId === ownerId();

/** Дни считаем в часовом поясе владельца — из его профиля; нет профиля — по UTC */
async function statsTz(): Promise<string> {
  const id = ownerId();
  if (!id) return "UTC";
  const { rows } = await db().query<{ tz: string | null }>("SELECT profile->>'tz' AS tz FROM users WHERE telegram_id = $1", [id]);
  const tz = rows[0]?.tz;
  return tz && isValidTimezone(tz) ? tz : "UTC";
}

/** Человек открыл приложение: первый раз за день прибавляет единицу к этому дню, дальше ничего не меняет */
export async function countVisit(telegramId: number, now = new Date()): Promise<void> {
  await db().query(
    `WITH first AS (
       UPDATE users SET visited_on = $2::date
       WHERE telegram_id = $1 AND (visited_on IS NULL OR visited_on < $2::date) RETURNING 1
     )
     INSERT INTO daily_visits (day, people) SELECT $2::date, 1 FROM first
     ON CONFLICT (day) DO UPDATE SET people = daily_visits.people + 1`,
    [telegramId, dayKey(now, await statsTz())],
  );
}

export async function getStats(now = new Date()): Promise<Stats> {
  const tz = await statsTz();
  const today = dayKey(now, tz);
  const weekAgo = addDays(today, -6);
  const from = addDays(today, 1 - DAYS);

  const [people, visits, first, sports, teams] = await Promise.all([
    db().query<{ total: number; new_week: number; week: number; onboarded: number; blocked: number }>(
      `SELECT count(*)::int AS total,
         count(*) FILTER (WHERE (created_at AT TIME ZONE $1)::date >= $2::date)::int AS new_week,
         count(*) FILTER (WHERE visited_on >= $2::date)::int AS week,
         count(*) FILTER (WHERE profile->>'onboarded' = 'true')::int AS onboarded,
         count(blocked_at)::int AS blocked
       FROM users`,
      [tz, weekAgo],
    ),
    db().query<{ day: string; people: number }>("SELECT day::text, people FROM daily_visits WHERE day BETWEEN $1::date AND $2::date", [from, today]),
    db().query<{ day: string | null }>("SELECT min(day)::text AS day FROM daily_visits"),
    db().query<{ id: SportId; people: number }>(
      `SELECT s.id, count(*)::int AS people
       FROM users CROSS JOIN LATERAL (SELECT DISTINCT jsonb_array_elements_text(profile->'sports') AS id) s
       WHERE profile->>'onboarded' = 'true' GROUP BY s.id`,
    ),
    // Команды снятой дисциплины остаются в профиле — их не считаем
    db().query<{ id: string; name: string | null; people: number }>(
      `SELECT t.id, max(profile->'teamCache'->t.id->>'name') AS name, count(*)::int AS people
       FROM users CROSS JOIN LATERAL (SELECT DISTINCT jsonb_array_elements_text(profile->'teams') AS id) t
       WHERE profile->>'onboarded' = 'true' AND (profile->'sports') ? (profile->'teamCache'->t.id->>'sport')
       GROUP BY t.id ORDER BY people DESC, t.id LIMIT $1`,
      [TOP_TEAMS],
    ),
  ]);

  const p = people.rows[0];
  const byDay = new Map(visits.rows.map((r) => [r.day, r.people]));
  const bySport = new Map(sports.rows.map((r) => [r.id, r.people]));
  // Имена — из каталога на русском: в профиле они на языке пользователя
  const names = new Map((await getTeams(teams.rows.map((t) => t.id))).map((t) => [t.id, t.name]));
  const since = first.rows[0].day ?? today;
  const visitedToday = byDay.get(today) ?? 0;

  return {
    today,
    since,
    total: p.total,
    newWeek: p.new_week,
    visitedToday,
    // Удаливший профиль сегодня остаётся в счёте дня, но не в списке людей
    visitedWeek: Math.max(p.week, visitedToday),
    days: Array.from({ length: DAYS }, (_, i) => {
      const day = addDays(from, i);
      return { day, people: byDay.get(day) ?? (day < since ? null : 0) };
    }),
    onboarded: p.onboarded,
    sports: SPORTS.filter((s) => s.available)
      .map((s) => ({ id: s.id, people: bySport.get(s.id) ?? 0 }))
      .sort((a, b) => b.people - a.people),
    teams: teams.rows.map((t) => ({ id: t.id, name: f1PickById(t.id, "ru")?.name ?? names.get(t.id) ?? t.name ?? t.id, people: t.people })),
    blocked: p.blocked,
  };
}
