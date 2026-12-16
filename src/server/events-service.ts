import { isAvailable } from "@/lib/catalog";
import { getMockEvents } from "@/lib/mock-events";
import { isValidTimezone } from "@/lib/time";
import type { SportEvent } from "@/lib/types";
import { hasDatabase } from "./db";
import { getEvent as dbGetEvent, listEvents, type Lang } from "./events-repo";
import { ADAPTERS } from "./sync";

/**
 * Сервис событий для API.
 * - Есть DATABASE_URL: события из PostgreSQL. Дисциплины, для которых адаптера ещё нет,
 *   добираются из мока (EVENTS_MOCK=off — отключить), чтобы экраны не пустели во время разработки.
 * - Нет DATABASE_URL: только мок, как в прототипе.
 */

const DAY = 24 * 3600_000;

/** У pg при отказе подключения message пустой (AggregateError), полезен code: ECONNREFUSED. */
function errText(err: unknown): string {
  if (err instanceof Error) return err.message || (err as Error & { code?: string }).code || err.name;
  return String(err);
}

function mockFill(): boolean {
  return process.env.EVENTS_MOCK !== "off";
}

function mockFor(tz: string, exclude: Set<string>): SportEvent[] {
  // Мок только для доступных дисциплин: «скоро» (баскетбол, хоккей) не показываем вовсе
  return getMockEvents(isValidTimezone(tz) ? tz : "UTC").filter((e) => isAvailable(e.sport) && !exclude.has(e.sport));
}

/** События на окно «вчера … +8 дней»: этого хватает экранам «Сегодня», «Завтра», «Неделя». */
export async function getEvents(tz: string, now = new Date(), lang: Lang = "ru"): Promise<{ events: SportEvent[]; source: "db" | "mock" }> {
  if (!hasDatabase()) return { events: mockFor(tz, new Set()), source: "mock" };
  try {
    const live = new Set<string>(ADAPTERS.flatMap((a) => a.sports));
    const fromDb = await listEvents(new Date(now.getTime() - 2 * DAY), new Date(now.getTime() + 9 * DAY), lang);
    const events = mockFill() ? [...fromDb, ...mockFor(tz, live)] : fromDb;
    events.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    return { events, source: "db" };
  } catch (err) {
    // База недоступна (например, не запущен Docker) — не роняем приложение, отдаём мок.
    console.error("[events] БД недоступна, отдаю мок:", errText(err));
    return { events: mockFor(tz, new Set()), source: "mock" };
  }
}

export async function getEventById(id: string, tz: string, lang: Lang = "ru"): Promise<SportEvent | null> {
  if (hasDatabase()) {
    try {
      const e = await dbGetEvent(id, lang);
      if (e) return e;
    } catch (err) {
      console.error("[events] БД недоступна:", errText(err));
    }
  }
  return getMockEvents(isValidTimezone(tz) ? tz : "UTC").find((x) => x.id === id) ?? null;
}
