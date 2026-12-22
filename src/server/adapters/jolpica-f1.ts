import { CIRCUITS, F1_DAYS_BACK, SESSIONS, circuitSlots, gpNames, gpNamesEn } from "./f1-names";
import type { F1Result, F1ResultRow } from "@/lib/types";
import { fetchJson, type Adapter, type NormalizedEvent } from "./types";

/**
 * Адаптер Jolpica-F1 (https://github.com/jolpica/jolpica-f1) — запасной источник F1 на случай сбоя OpenF1.
 * Без ключа; лимит 4 запроса/с и 500/ч, поэтому только фоновая синхронизация.
 * Данные под CC BY-NC-SA 4.0: источник показываем в карточке события.
 */

const BASE = "https://api.jolpi.ca/ergast/f1";

interface Session {
  date: string;
  time?: string;
}

interface JolpicaRace {
  season: string;
  round: string;
  raceName: string;
  date: string;
  time?: string;
  Circuit: { circuitId: string; circuitName: string; Location: { locality: string; country: string } };
  [session: string]: unknown;
}

interface RacesResponse {
  MRData: { total: string; limit: string; offset: string; RaceTable: { season?: string; Races: JolpicaRace[] } };
}

async function fetchSeason(season: number | "current"): Promise<JolpicaRace[]> {
  const races: JolpicaRace[] = [];
  for (let offset = 0; ; offset += 100) {
    const data = await fetchJson<RacesResponse>(`${BASE}/${season}/races/?limit=100&offset=${offset}`);
    races.push(...data.MRData.RaceTable.Races);
    if (offset + 100 >= Number(data.MRData.total)) break;
  }
  return races;
}

/** Гонка Jolpica → события по сессиям уик-энда. Сессии без времени пропускаем. */
export function raceToEvents(race: JolpicaRace, place = race.Circuit.circuitId): NormalizedEvent[] {
  const { circuitId, Location } = race.Circuit;
  const [tz, city] = CIRCUITS[circuitId] ?? ["UTC", Location.locality];
  const { tournament, shortName } = gpNames(race.raceName, CIRCUITS[circuitId]?.[1]);
  const en = gpNamesEn(race.raceName, Location.locality);
  const raceSession: Session = { date: race.date, time: race.time };

  const events: NormalizedEvent[] = [];
  const seen = new Set<string>();
  for (const s of SESSIONS) {
    const session = (s.key === "Race" ? raceSession : race[s.key]) as Session | undefined;
    if (!session?.date || !session.time || seen.has(s.id)) continue;
    seen.add(s.id);
    const startsAt = new Date(`${session.date}T${session.time.endsWith("Z") ? session.time : session.time + "Z"}`);
    if (Number.isNaN(startsAt.getTime())) continue;
    events.push({
      id: `f1-${race.season}-${place}-${s.id}`,
      externalId: `${race.season}/${place}/${s.id}`,
      sport: "f1",
      title: s.title,
      tournament,
      shortName,
      participants: [],
      startsAt: startsAt.toISOString(),
      durationMin: s.durationMin,
      source: "Jolpica-F1",
      venue: { city, tz },
      en: { title: s.en, tournament: en.tournament, shortName: en.shortName, venueCity: Location.locality },
      ...("segments" in s ? { segments: [...s.segments] } : {}),
      raw: s.key === "Race" ? { ...race } : undefined,
    });
  }
  return events;
}

// ── Результаты ──────────────────────────────────────────────────────────────

interface JolpicaRow {
  position: string;
  positionText?: string;
  points?: string;
  status?: string;
  Driver: { driverId: string; code?: string; givenName: string; familyName: string };
  Constructor: { constructorId: string };
  Time?: { time: string };
  Q1?: string;
  Q2?: string;
  Q3?: string;
}

/** Сессия Jolpica → наш id сессии и ключ протокола в ответе */
const RESULT_KINDS = [
  { path: "results", key: "Results", session: "race" },
  { path: "sprint", key: "SprintResults", session: "sprint" },
  { path: "qualifying", key: "QualifyingResults", session: "quali" },
] as const;

function toRow(r: JolpicaRow, quali: boolean): F1ResultRow {
  const classified = !r.positionText || /^\d+$/.test(r.positionText);
  const time = quali ? (r.Q3 || r.Q2 || r.Q1) : (r.Time?.time ?? (/lap/i.test(r.status ?? "") ? r.status : undefined));
  return {
    pos: Number(r.position),
    driver: r.Driver.driverId,
    code: r.Driver.code ?? r.Driver.familyName.slice(0, 3).toUpperCase(),
    name: `${r.Driver.givenName} ${r.Driver.familyName}`,
    team: r.Constructor.constructorId,
    ...(time ? { time } : {}),
    ...(!quali && r.points ? { points: Number(r.points) } : {}),
    ...(!quali && !classified && r.status ? { status: r.status } : {}),
  };
}

/** Протоколы недавних этапов → в result соответствующих сессий */
async function attachResults(races: { race: JolpicaRace; events: NormalizedEvent[] }[], now: Date) {
  for (const { race, events } of races) {
    const { season, round: r } = race;
    for (const kind of RESULT_KINDS) {
      const ev = events.find((e) => e.id.endsWith(`-${kind.session}`));
      if (!ev || new Date(ev.startsAt) > now) continue;
      await new Promise((res) => setTimeout(res, 300)); // лимит 4 запроса/с
      const data = await fetchJson<{ MRData: { RaceTable: { Races: Record<string, unknown>[] } } }>(
        `${BASE}/${season}/${r}/${kind.path}/?limit=40`,
      ).catch(() => null); // сбой одного протокола не должен ронять календарь
      const rows = data?.MRData.RaceTable.Races[0]?.[kind.key] as JolpicaRow[] | undefined;
      if (rows?.length) ev.result = { kind: "f1", rows: rows.map((x) => toRow(x, kind.session === "quali")) } satisfies F1Result;
    }
  }
}

export const jolpicaF1: Adapter = {
  source: "Jolpica-F1",
  key: "f1",
  intervalMin: 60,
  sports: ["f1"],
  async fetch() {
    // Текущий сезон и следующий: календарь следующего обычно публикуют к концу года.
    const now = new Date();
    const from = now.getTime() - F1_DAYS_BACK * 86400_000;
    const year = now.getUTCFullYear();
    const out: { race: JolpicaRace; events: NormalizedEvent[] }[] = [];
    for (const season of [year, year + 1]) {
      const races = await fetchSeason(season);
      const slot = circuitSlots();
      for (const race of races) {
        const events = raceToEvents(race, slot(race.Circuit.circuitId)!).filter((e) => new Date(e.startsAt).getTime() > from);
        if (events.length) out.push({ race, events });
      }
      await new Promise((r) => setTimeout(r, 300)); // вежливо к лимиту 4 запроса/с
    }
    await attachResults(out, now);
    return { events: out.flatMap((x) => x.events) };
  },
};
