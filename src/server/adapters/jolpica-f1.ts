import { CIRCUITS, SESSIONS, gpNames, gpNamesEn } from "./f1-names";
import { fetchJson, type Adapter, type NormalizedEvent } from "./types";

/**
 * Адаптер Jolpica-F1 (https://github.com/jolpica/jolpica-f1).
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
export function raceToEvents(race: JolpicaRace): NormalizedEvent[] {
  const { circuitId, Location } = race.Circuit;
  const [tz, city] = CIRCUITS[circuitId] ?? ["UTC", Location.locality];
  const { tournament, shortName } = gpNames(race.raceName, CIRCUITS[circuitId]?.[1]);
  const en = gpNamesEn(race.raceName, Location.locality);
  const round = race.round.padStart(2, "0");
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
      id: `f1-${race.season}-${round}-${s.id}`,
      externalId: `${race.season}/${race.round}/${s.id}`,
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

export const jolpicaF1: Adapter = {
  source: "Jolpica-F1",
  key: "f1",
  // Календарь F1 известен на сезон вперёд и меняется редко
  intervalMin: 1440,
  sports: ["f1"],
  async fetch() {
    // Текущий сезон и следующий: календарь следующего обычно публикуют к концу года.
    const year = new Date().getUTCFullYear();
    const out: NormalizedEvent[] = [];
    for (const season of [year, year + 1]) {
      const races = await fetchSeason(season);
      for (const r of races) out.push(...raceToEvents(r));
      await new Promise((r) => setTimeout(r, 300)); // вежливо к лимиту 4 запроса/с
    }
    return { events: out };
  },
};
