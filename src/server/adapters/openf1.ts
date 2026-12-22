import { f1DriverIdByLastName, f1TeamIdByName } from "@/lib/f1-grid";
import type { F1Result, F1ResultRow } from "@/lib/types";
import { CIRCUITS, F1_DAYS_BACK, OPENF1_CIRCUITS, SESSIONS, circuitSlots, gpNames, gpNamesEn } from "./f1-names";
import { jolpicaF1 } from "./jolpica-f1";
import { fetchJson, sleep, type Adapter, type NormalizedEvent } from "./types";

/**
 * Адаптер OpenF1 (https://openf1.org) — основной источник F1: календарь, отмены, протоколы.
 * Без ключа; лимит 3 запроса/с и 30/мин. От 30 минут до начала сессии до 30 минут после её конца данные
 * считаются «живыми» и бесплатно могут не отдаваться — тогда выручает запасной источник (backup), а мы пробуем снова.
 */

const BASE = "https://api.openf1.org/v1";
/** 30 запросов в минуту → не чаще раза в 2 с, берём с запасом */
const GAP_MS = 2200;

interface OfMeeting {
  meeting_key: number;
  meeting_name: string;
  location: string;
  circuit_key: number;
  date_start: string;
  is_cancelled?: boolean;
}

interface OfSession {
  session_key: number;
  meeting_key: number;
  session_name: string;
  date_start: string;
  is_cancelled?: boolean;
}

export interface OfResult {
  position: number | null;
  driver_number: number;
  points?: number | null;
  dnf?: boolean;
  dns?: boolean;
  dsq?: boolean;
  /** Секунды; у квалификации — [Q1, Q2, Q3] */
  duration: number | null | (number | null)[];
  /** Секунды или «+1 LAP» */
  gap_to_leader: number | string | null | (number | string | null)[];
}

export interface OfDriver {
  driver_number: number;
  full_name: string;
  first_name?: string | null;
  last_name?: string | null;
  name_acronym: string;
  team_name: string;
}

/** Список; «No results found» (404) у OpenF1 означает «пока пусто», а не сбой */
async function list<T>(path: string): Promise<T[]> {
  await sleep(GAP_MS);
  try {
    return await fetchJson<T[]>(`${BASE}/${path}`);
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("404 ")) return [];
    throw err;
  }
}

/** Секунды → «1:23.956» или «1:27:39.624» */
function clock(sec: number): string {
  const ms = Math.round(sec * 1000);
  const h = Math.floor(ms / 3600_000);
  const m = Math.floor(ms / 60_000) % 60;
  const s = ((ms % 60_000) / 1000).toFixed(3).padStart(6, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

function gap(g: OfResult["gap_to_leader"]): string | undefined {
  if (typeof g === "number") return g < 60 ? `+${g.toFixed(3)}` : `+${clock(g)}`;
  const laps = typeof g === "string" ? g.match(/^\+(\d+) LAPS?$/i) : null;
  return laps ? `+${laps[1]} ${laps[1] === "1" ? "Lap" : "Laps"}` : undefined;
}

/** «HULKENBERG» → «Hulkenberg» */
const nice = (s: string) => s.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());

/** Протокол OpenF1 → наш. Нет победителя — протокол ещё не готов */
export function toResult(results: OfResult[], drivers: OfDriver[], quali: boolean): F1Result | undefined {
  if (!results.some((r) => r.position === 1)) return undefined;
  const byNumber = new Map(drivers.map((d) => [d.driver_number, d]));
  // Без места — в конце: сошедшие, не стартовавшие, дисквалифицированные
  const tail = (r: OfResult) => (r.position != null ? 0 : r.dsq ? 3 : r.dns ? 2 : 1);
  const sorted = [...results].sort((a, b) => tail(a) - tail(b) || (a.position ?? 0) - (b.position ?? 0));
  const rows = sorted.map((r, i): F1ResultRow => {
    const d = byNumber.get(r.driver_number);
    const last = d?.last_name || d?.full_name.split(" ").pop() || String(r.driver_number);
    const status = r.dsq ? "Disqualified" : r.dns ? "Did not start" : r.dnf ? "Retired" : undefined;
    let time: string | undefined;
    if (quali) {
      const laps = Array.isArray(r.duration) ? r.duration : [r.duration];
      const best = laps.filter((x): x is number => x != null).pop();
      time = best === undefined ? undefined : clock(best);
    } else if (!status) {
      time = r.position === 1 && typeof r.duration === "number" ? clock(r.duration) : gap(r.gap_to_leader);
    }
    return {
      pos: r.position ?? i + 1,
      driver: f1DriverIdByLastName(last),
      code: d?.name_acronym ?? last.slice(0, 3).toUpperCase(),
      name: d ? nice(d.first_name ? `${d.first_name} ${last}` : d.full_name) : `№ ${last}`,
      team: d ? f1TeamIdByName(d.team_name) : "",
      ...(time ? { time } : {}),
      ...(!quali && r.points != null ? { points: r.points } : {}),
      ...(!quali && status ? { status } : {}),
    };
  });
  return { kind: "f1", rows };
}

/** Календарь сезона → события. Отменённые этапы остаются со статусом «отменено», тесты пропускаем */
export function seasonToEvents(year: number, meetings: OfMeeting[], sessions: OfSession[]): { event: NormalizedEvent; key: number }[] {
  const out: { event: NormalizedEvent; key: number }[] = [];
  const slot = circuitSlots();
  const races = meetings
    .filter((m) => / Grand Prix/.test(m.meeting_name))
    // Сначала действующие: если отменённый этап вернули на ту же трассу с новой датой, остаётся новый
    .sort((a, b) => Number(!!a.is_cancelled) - Number(!!b.is_cancelled) || a.date_start.localeCompare(b.date_start));
  for (const m of races) {
    const circuit = OPENF1_CIRCUITS[m.circuit_key] ?? `c${m.circuit_key}`;
    const place = slot(circuit, !!m.is_cancelled);
    if (!place) continue;
    const [tz, city] = CIRCUITS[circuit] ?? ["UTC", m.location];
    const ru = gpNames(m.meeting_name, CIRCUITS[circuit]?.[1]);
    const en = gpNamesEn(m.meeting_name, m.location);
    for (const x of sessions) {
      const s = x.meeting_key === m.meeting_key ? SESSIONS.find((k) => k.en === x.session_name) : undefined;
      const start = new Date(x.date_start);
      if (!s || Number.isNaN(start.getTime())) continue;
      out.push({
        key: x.session_key,
        event: {
          id: `f1-${year}-${place}-${s.id}`,
          externalId: `${year}/${place}/${s.id}`,
          sport: "f1",
          title: s.title,
          tournament: ru.tournament,
          shortName: ru.shortName,
          participants: [],
          startsAt: start.toISOString(),
          durationMin: s.durationMin,
          ...(m.is_cancelled || x.is_cancelled ? { status: "cancelled" as const } : {}),
          source: "OpenF1",
          venue: { city, tz },
          en: { title: s.en, tournament: en.tournament, shortName: en.shortName, venueCity: m.location },
          ...("segments" in s ? { segments: [...s.segments] } : {}),
          raw: x,
        },
      });
    }
  }
  return out;
}

export const openF1: Adapter = {
  source: "OpenF1",
  key: "f1",
  // Протокол выходит вскоре после сессии, поэтому раз в час; обычно это 4 запроса, после гонок — до 10
  intervalMin: 60,
  sports: ["f1"],
  backup: jolpicaF1,
  async fetch() {
    const now = Date.now();
    const year = new Date(now).getUTCFullYear();
    const found: { event: NormalizedEvent; key: number }[] = [];
    for (const y of [year, year + 1]) {
      const meetings = await list<OfMeeting>(`meetings?year=${y}`);
      const sessions = await list<OfSession>(`sessions?year=${y}`);
      found.push(...seasonToEvents(y, meetings, sessions));
    }
    if (!found.length) throw new Error("OpenF1: пустой календарь");
    const recent = found.filter((x) => new Date(x.event.startsAt).getTime() > now - F1_DAYS_BACK * 86400_000);
    for (const { event: e, key } of recent) {
      const ended = new Date(e.startsAt).getTime() + e.durationMin * 60_000 < now;
      if (!ended || e.status || !/-(race|sprint|quali)$/.test(e.id)) continue;
      try {
        const results = await list<OfResult>(`session_result?session_key=${key}`);
        if (!results.length) continue;
        const result = toResult(results, await list<OfDriver>(`drivers?session_key=${key}`), e.id.endsWith("-quali"));
        if (result) e.result = result;
      } catch (err) {
        // Сбой одного протокола не должен ронять календарь
        console.error(`[openf1] протокол ${e.id}:`, err instanceof Error ? err.message : err);
      }
    }
    return { events: recent.map((x) => x.event) };
  },
};
