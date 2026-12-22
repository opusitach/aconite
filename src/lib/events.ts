import { sportById } from "./catalog";
import { hasF1Picks } from "./f1-grid";
import { messages, type Lang } from "./i18n";
import type { EventStatus, Profile, SportEvent } from "./types";

export function eventStart(e: SportEvent): Date {
  return new Date(e.startsAt);
}

/** В назначенное время не состоится: перенесено (новой даты пока нет) или отменено */
export function isOff(e: SportEvent): e is SportEvent & { status: "postponed" | "cancelled" } {
  return e.status === "postponed" || e.status === "cancelled";
}

export function eventStatus(e: SportEvent, now = new Date()): EventStatus {
  if (isOff(e)) return e.status;
  // Итог бывает только у завершённого события: протокол сессии F1 или счёт с победителем (ничья — "draw")
  if (e.result?.kind === "f1" || e.result?.winner) return "finished";
  const start = eventStart(e).getTime();
  const end = start + e.durationMin * 60_000;
  const t = now.getTime();
  if (t < start) return "scheduled";
  if (t < end) return "live";
  return "finished";
}

/** Событие попадает в расписание, если выбран вид спорта и (для F1) включён весь сезон,
 *  либо участвует хотя бы одна выбранная команда. Если в дисциплине команды не выбраны — показываем всё. */
export function matchesProfile(e: SportEvent, profile: Profile, teamSportIds: Set<string>): boolean {
  if (!profile.sports.includes(e.sport)) return false;
  // Сессии F1 общие для всех: выбран пилот или команда — показываем весь уик-энд
  if (sportById(e.sport).wholeSeason) return profile.f1All || hasF1Picks(profile);
  if (!teamSportIds.has(e.sport)) return true;
  return e.participants.some((p) => profile.teams.includes(p.id));
}

export function eventSubtitle(e: SportEvent): string {
  return [e.tournament, e.stage].filter(Boolean).join(e.sport === "football" ? ", " : " · ");
}

const FOOTBALL_TAGS: Record<string, string> = {
  "Premier League": "EPL",
  LaLiga: "LALIGA",
  Bundesliga: "BUNDESLIGA",
  "Serie A": "SERIE A",
  "Ligue 1": "LIGUE 1",
  "Champions League": "UCL",
  РПЛ: "РПЛ",
  АПЛ: "АПЛ",
  "Ла Лига": "ЛА ЛИГА",
  Бундеслига: "БУНДЕСЛИГА",
  "Серия А": "СЕРИЯ А",
  "Лига 1": "ЛИГА 1",
  "Лига чемпионов": "ЛЧ",
};

export function sportTag(e: SportEvent, lang: Lang = "ru"): string {
  if (e.sport === "football") {
    const tag = FOOTBALL_TAGS[e.tournament];
    if (tag) return tag;
    if (e.tournament.startsWith("Кубок")) return "КУБОК";
  }
  return messages(lang).sports[e.sport]?.tag ?? sportById(e.sport).tag;
}
