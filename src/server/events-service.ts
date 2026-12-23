import { isAvailable } from "@/lib/catalog";
import { getMockEvents } from "@/lib/mock-events";
import { isValidTimezone } from "@/lib/time";
import type { CalendarEvent, SportEvent } from "@/lib/types";
import { hasDatabase } from "./db";
import { DAYS_AHEAD } from "./adapters/types";
import { getEvent as dbGetEvent, listCalendar, listEvents, type Lang } from "./events-repo";
import { ADAPTERS } from "./sync";

/**
 * Сервис событий для API: события из PostgreSQL.
 * При разработке пустые места закрывает мок: дисциплины без адаптера, нет DATABASE_URL или база выключена.
 * На сервере мока нет (mockAllowed): если база недоступна, функции ниже бросают ошибку, API отвечает 503,
 * и приложение честно пишет «Не удалось загрузить».
 */

const DAY = 24 * 3600_000;

/** У pg при отказе подключения message пустой (AggregateError), полезен code: ECONNREFUSED. */
function errText(err: unknown): string {
  if (err instanceof Error) return err.message || (err as Error & { code?: string }).code || err.name;
  return String(err);
}

/** Можно ли показывать выдуманные данные. На сервере (npm run start) — никогда, при разработке — пока не EVENTS_MOCK=off */
export function mockAllowed(): boolean {
  return process.env.NODE_ENV !== "production" && process.env.EVENTS_MOCK !== "off";
}

function mockFor(tz: string, exclude: Set<string>): SportEvent[] {
  // Мок только для доступных дисциплин: «скоро» (баскетбол, хоккей) не показываем вовсе
  return getMockEvents(isValidTimezone(tz) ? tz : "UTC").filter((e) => isAvailable(e.sport) && !exclude.has(e.sport));
}

/** События на окно «вчера … +8 дней»: этого хватает экранам «Сегодня», «Завтра», «Неделя». */
export async function getEvents(tz: string, now = new Date(), lang: Lang = "ru"): Promise<{ events: SportEvent[]; source: "db" | "mock" }> {
  const mock = mockAllowed();
  if (mock && !hasDatabase()) return { events: mockFor(tz, new Set()), source: "mock" };
  try {
    const live = new Set<string>(ADAPTERS.flatMap((a) => a.sports));
    const fromDb = await listEvents(new Date(now.getTime() - 2 * DAY), new Date(now.getTime() + 9 * DAY), lang);
    const events = mock ? [...fromDb, ...mockFor(tz, live)] : fromDb;
    events.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    return { events, source: "db" };
  } catch (err) {
    // Не запущен Docker на компьютере — показываем мок; на сервере выдуманные матчи недопустимы
    console.error(`[events] БД недоступна${mock ? ", отдаю мок" : ""}:`, errText(err));
    if (!mock) throw err;
    return { events: mockFor(tz, new Set()), source: "mock" };
  }
}

/** События для календаря: со вчерашнего дня (в других поясах он ещё идёт) и на всё, что отдают источники */
export async function getCalendar(tz: string, now = new Date(), lang: Lang = "ru"): Promise<CalendarEvent[]> {
  const mock = mockAllowed();
  const fromMock = () =>
    mockFor(tz, new Set()).map(({ id, sport, title, tournament, shortName, startsAt, status, participants }) => ({
      id, sport, title, tournament, shortName, startsAt, status, participants: participants.map((p) => ({ id: p.id })),
    }));
  if (mock && !hasDatabase()) return fromMock();
  try {
    return await listCalendar(new Date(now.getTime() - 2 * DAY), new Date(now.getTime() + DAYS_AHEAD * DAY), lang);
  } catch (err) {
    console.error(`[calendar] БД недоступна${mock ? ", отдаю мок" : ""}:`, errText(err));
    if (!mock) throw err;
    return fromMock();
  }
}

/** Одно событие; null — такого нет */
export async function getEventById(id: string, tz: string, lang: Lang = "ru"): Promise<SportEvent | null> {
  const mock = mockAllowed();
  if (!mock || hasDatabase()) {
    try {
      const e = await dbGetEvent(id, lang);
      if (e || !mock) return e;
    } catch (err) {
      console.error("[events] БД недоступна:", errText(err));
      if (!mock) throw err;
    }
  }
  return getMockEvents(isValidTimezone(tz) ? tz : "UTC").find((x) => x.id === id) ?? null;
}
