import { TEAMS } from "./catalog";
import type { Participant, SportEvent } from "./types";
import { addDays, dayKey, zonedToUtc } from "./time";

/**
 * Моковый «сервис событий». Даты строятся относительно текущего момента,
 * чтобы в демо всегда были live-событие, ближайший матч и полная неделя.
 * В проде здесь будет запрос к сервису событий (PostgreSQL, UTC).
 */

const p = (id: string): Participant => {
  const t = TEAMS.find((x) => x.id === id)!;
  return { id: t.id, name: t.name, short: t.short };
};

const MIN = 60_000;

export function getMockEvents(anchorTz = "Europe/Prague", now = new Date()): SportEvent[] {
  // Округляем «сейчас» до 10 минут — так времена выглядят как в реальном расписании.
  const today = dayKey(now, anchorTz);
  const at = (dayOffset: number, hh: number, mm = 0) => {
    const [y, m, d] = addDays(today, dayOffset).split("-").map(Number);
    return zonedToUtc(y, m, d, hh, mm, anchorTz).toISOString();
  };

  // Границы текущего дня — «сегодняшние» события не должны уехать во вчера/завтра.
  const dayStart = new Date(at(0, 0)).getTime();
  const dayEnd = new Date(at(1, 0)).getTime() - MIN;
  const round5 = (t: number) => Math.round(t / (5 * MIN)) * 5 * MIN;
  const t = now.getTime();
  const past = (min: number) => new Date(Math.max(dayStart, round5(t - min * MIN))).toISOString();
  /** Будущее событие: желаемое смещение, но не позже конца дня (сжимаем пропорционально). */
  const left = (dayEnd - t) / MIN;
  const ahead = (min: number) => {
    const m = min <= left - 10 ? min : Math.max(5, (min / 360) * (left - 5));
    return new Date(Math.min(dayEnd, Math.max(t + 5 * MIN, round5(t + m * MIN)))).toISOString();
  };

  const bahrain = { city: "Сахир", tz: "Asia/Bahrain" };
  const moscow = { city: "Москва", tz: "Europe/Moscow" };
  const spb = { city: "Санкт-Петербург", tz: "Europe/Moscow" };
  const blast = { city: "Копенгаген", tz: "Europe/Copenhagen" };
  const boston = { city: "Бостон", tz: "America/New_York" };

  return [
    // ── Сегодня (относительно текущего момента)
    {
      id: "f1-bah-fp3",
      sport: "f1",
      title: "Практика 3",
      tournament: "Гран-при Бахрейна",
      shortName: "Бахрейн",
      participants: [],
      startsAt: past(200),
      durationMin: 60,
      source: "Jolpica-F1",
      venue: bahrain,
    },
    {
      id: "f1-bah-quali",
      sport: "f1",
      title: "Квалификация",
      tournament: "Гран-при Бахрейна",
      shortName: "Бахрейн",
      participants: [],
      startsAt: past(20),
      durationMin: 60,
      source: "Jolpica-F1",
      venue: bahrain,
      segments: ["Q1", "Q2", "Q3"],
    },
    {
      id: "rpl-zen-krd",
      sport: "football",
      title: "Зенит — Краснодар",
      tournament: "РПЛ",
      stage: "22-й тур",
      participants: [p("zenit"), p("krasnodar")],
      startsAt: ahead(130),
      durationMin: 110,
      source: "football-data.org",
      venue: spb,
    },
    {
      id: "rpl-spa-cska",
      sport: "football",
      title: "Спартак — ЦСКА",
      tournament: "РПЛ",
      stage: "22-й тур",
      participants: [p("spartak"), p("cska")],
      startsAt: ahead(250),
      durationMin: 110,
      source: "football-data.org",
      venue: moscow,
    },
    {
      id: "blast-ts-g2",
      sport: "cs2",
      title: "Team Spirit — G2",
      tournament: "BLAST Open",
      stage: "группа A",
      participants: [p("spirit"), p("g2")],
      startsAt: ahead(340),
      durationMin: 150,
      source: "PandaScore",
      venue: blast,
    },

    // ── Завтра
    {
      id: "f1-bah-race",
      sport: "f1",
      title: "Гонка",
      tournament: "Гран-при Бахрейна",
      shortName: "Бахрейн",
      participants: [],
      startsAt: at(1, 16),
      durationMin: 120,
      source: "Jolpica-F1",
      venue: bahrain,
    },
    {
      id: "blast-ts-navi",
      sport: "cs2",
      title: "Team Spirit — NAVI",
      tournament: "BLAST Open",
      stage: "плей-офф",
      participants: [p("spirit"), p("navi")],
      startsAt: at(1, 18),
      durationMin: 150,
      source: "PandaScore",
      venue: blast,
    },

    // ── Неделя
    {
      id: "nba-bos-lal",
      sport: "basketball",
      title: "Celtics — Lakers",
      tournament: "NBA",
      stage: "регулярный сезон",
      participants: [p("celtics"), p("lakers")],
      startsAt: at(3, 1, 30),
      durationMin: 150,
      source: "API-Sports",
      venue: boston,
    },
    {
      id: "iem-navi-faze",
      sport: "cs2",
      title: "NAVI — FaZe",
      tournament: "IEM",
      stage: "группа B",
      participants: [p("navi"), p("faze")],
      startsAt: at(3, 20),
      durationMin: 150,
      source: "PandaScore",
      venue: blast,
    },
    {
      id: "cup-spa-zen",
      sport: "football",
      title: "Спартак — Зенит",
      tournament: "Кубок России",
      stage: "1/4 финала",
      participants: [p("spartak"), p("zenit")],
      startsAt: at(4, 19),
      durationMin: 110,
      source: "football-data.org",
      venue: moscow,
    },
    {
      id: "iem-ts-faze",
      sport: "cs2",
      title: "Team Spirit — FaZe",
      tournament: "IEM",
      stage: "группа A",
      participants: [p("spirit"), p("faze")],
      startsAt: at(5, 17, 30),
      durationMin: 150,
      source: "PandaScore",
      venue: blast,
    },
  ];
}
