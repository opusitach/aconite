import type { CalendarEvent, EventResult, EventStatus, SportEvent } from "@/lib/types";
import type { EventEn, NormalizedEvent } from "./adapters/types";
import { db } from "./db";

interface EventRow {
  id: string;
  source: string;
  sport: SportEvent["sport"];
  title: string;
  tournament: string;
  short_name: string | null;
  stage: string | null;
  participants: SportEvent["participants"];
  starts_at: Date;
  duration_min: number;
  status: EventStatus | null;
  venue_city: string;
  venue_tz: string;
  segments: string[] | null;
  i18n: { en?: EventEn } | null;
  result: EventResult | null;
  time_tbd: boolean | null;
}

export type Lang = "ru" | "en";

function rowToEvent(r: EventRow, lang: Lang): SportEvent {
  const en = lang === "en" ? r.i18n?.en : undefined;
  const shortName = en?.shortName ?? r.short_name;
  const stage = en ? (en.stage ?? r.stage) : r.stage;
  return {
    id: r.id,
    sport: r.sport,
    title: en?.title ?? r.title,
    tournament: en?.tournament ?? r.tournament,
    ...(shortName ? { shortName } : {}),
    ...(stage ? { stage } : {}),
    participants: en?.participants
      ? r.participants.map((p) => ({ ...p, ...(en.participants![p.id] ?? {}) }))
      : r.participants,
    startsAt: r.starts_at.toISOString(),
    ...(r.time_tbd ? { timeTbd: true } : {}),
    durationMin: r.duration_min,
    ...(r.status ? { status: r.status } : {}),
    source: r.source,
    venue: { city: en?.venueCity ?? r.venue_city, tz: r.venue_tz },
    ...(r.segments ? { segments: r.segments } : {}),
    ...(r.result ? { result: r.result } : {}),
  };
}

// football-data.org: у дальних матчей назначена только дата — статус SCHEDULED и время 00:00
const TIME_TBD = `(raw->>'status' = 'SCHEDULED' AND raw->>'utcDate' LIKE '%T00:00:00Z') AS time_tbd`;

const COLS = `id, source, sport, title, tournament, short_name, stage, participants, starts_at,
  duration_min, status, venue_city, venue_tz, segments, i18n, result, ${TIME_TBD}`;

/** Подставляет участникам логотипы из каталога команд (одним запросом на всю выборку). */
async function withLogos(events: SportEvent[]): Promise<SportEvent[]> {
  const ids = [...new Set(events.flatMap((e) => e.participants.map((p) => p.id)))];
  if (!ids.length) return events;
  const { rows } = await db().query<{ id: string; logo_url: string }>(
    "SELECT id, logo_url FROM teams WHERE id = ANY($1) AND logo_url IS NOT NULL",
    [ids],
  );
  const logos = new Map(rows.map((r) => [r.id, r.logo_url]));
  for (const e of events) {
    e.participants = e.participants.map((p) => (logos.has(p.id) ? { ...p, logo: logos.get(p.id) } : p));
  }
  return events;
}

/** События, которые пересекаются с интервалом [from, to). Время в БД — UTC. */
export async function listEvents(from: Date, to: Date, lang: Lang = "ru"): Promise<SportEvent[]> {
  const { rows } = await db().query<EventRow>(
    `SELECT ${COLS} FROM events
     WHERE starts_at < $2 AND starts_at + make_interval(mins => duration_min) > $1
     ORDER BY starts_at, id`,
    [from, to],
  );
  return withLogos(rows.map((r) => rowToEvent(r, lang)));
}

/** События интервала [from, to) для календаря: без логотипов, протоколов и прочего, чего там не видно */
export async function listCalendar(from: Date, to: Date, lang: Lang = "ru"): Promise<CalendarEvent[]> {
  type Row = Pick<EventRow, "id" | "sport" | "title" | "tournament" | "short_name" | "starts_at" | "status" | "time_tbd"> & {
    en: EventEn | null;
    team_ids: string[];
  };
  const { rows } = await db().query<Row>(
    `SELECT id, sport, title, tournament, short_name, starts_at, status, i18n->'en' AS en,
       jsonb_path_query_array(participants, '$[*].id') AS team_ids, ${TIME_TBD}
     FROM events WHERE starts_at >= $1 AND starts_at < $2 ORDER BY starts_at, id`,
    [from, to],
  );
  return rows.map((r) => {
    const en = lang === "en" ? r.en : null;
    const shortName = en?.shortName ?? r.short_name;
    return {
      id: r.id,
      sport: r.sport,
      title: en?.title ?? r.title,
      tournament: en?.tournament ?? r.tournament,
      ...(shortName ? { shortName } : {}),
      startsAt: r.starts_at.toISOString(),
      ...(r.time_tbd ? { timeTbd: true } : {}),
      ...(r.status ? { status: r.status } : {}),
      participants: r.team_ids.map((id) => ({ id })),
    };
  });
}

export async function getEvent(id: string, lang: Lang = "ru"): Promise<SportEvent | null> {
  const { rows } = await db().query<EventRow>(`SELECT ${COLS} FROM events WHERE id = $1`, [id]);
  return rows[0] ? (await withLogos([rowToEvent(rows[0], lang)]))[0] : null;
}

/** Вставка или обновление по id. Возвращает число затронутых строк. */
export const upsertEvents = (events: NormalizedEvent[]) =>
  writeEvents(events, `sport = EXCLUDED.sport, title = EXCLUDED.title, tournament = EXCLUDED.tournament,
           source = EXCLUDED.source, external_id = EXCLUDED.external_id,
           short_name = EXCLUDED.short_name, stage = EXCLUDED.stage, participants = EXCLUDED.participants,
           starts_at = EXCLUDED.starts_at, duration_min = EXCLUDED.duration_min, status = EXCLUDED.status,
           venue_city = EXCLUDED.venue_city, venue_tz = EXCLUDED.venue_tz, segments = EXCLUDED.segments,
           raw = EXCLUDED.raw, i18n = EXCLUDED.i18n,
           -- источник временно не отдал результат (сбой запроса) — не стираем уже известный
           result = COALESCE(EXCLUDED.result, events.result), updated_at = now()`);

/** Запасной источник: добавить события, которых нет, и результаты там, где их ещё нет. Остальное не меняется. */
export const fillEvents = (events: NormalizedEvent[]) =>
  writeEvents(events, `result = EXCLUDED.result, source = EXCLUDED.source, updated_at = now()
           WHERE events.result IS NULL AND EXCLUDED.result IS NOT NULL`);

async function writeEvents(events: NormalizedEvent[], onConflict: string): Promise<number> {
  if (!events.length) return 0;
  const client = await db().connect();
  try {
    await client.query("BEGIN");
    let n = 0;
    for (const e of events) {
      const res = await client.query(
        `INSERT INTO events (id, source, external_id, sport, title, tournament, short_name, stage,
           participants, starts_at, duration_min, status, venue_city, venue_tz, segments, raw, i18n, result)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
         ON CONFLICT (id) DO UPDATE SET ${onConflict}`,
        [
          e.id, e.source, e.externalId, e.sport, e.title, e.tournament, e.shortName ?? null, e.stage ?? null,
          JSON.stringify(e.participants), e.startsAt, e.durationMin, e.status ?? null,
          e.venue.city, e.venue.tz, e.segments ? JSON.stringify(e.segments) : null,
          e.raw === undefined ? null : JSON.stringify(e.raw),
          JSON.stringify(e.en ? { en: e.en } : {}),
          e.result ? JSON.stringify(e.result) : null,
        ],
      );
      n += res.rowCount ?? 0;
    }
    await client.query("COMMIT");
    return n;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
