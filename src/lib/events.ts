import { sportById } from "./catalog";
import type { EventStatus, Profile, SportEvent } from "./types";

export function eventStart(e: SportEvent): Date {
  return new Date(e.startsAt);
}

export function eventStatus(e: SportEvent, now = new Date()): EventStatus {
  if (e.status === "postponed" || e.status === "cancelled") return e.status;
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
  if (sportById(e.sport).wholeSeason) return profile.f1All;
  if (!teamSportIds.has(e.sport)) return true;
  return e.participants.some((p) => profile.teams.includes(p.id));
}

export function eventSubtitle(e: SportEvent): string {
  return [e.tournament, e.stage].filter(Boolean).join(e.sport === "football" ? ", " : " · ");
}

export function sportTag(e: SportEvent): string {
  if (e.sport === "football") {
    if (e.tournament === "РПЛ") return "РПЛ";
    if (e.tournament.startsWith("Кубок")) return "КУБОК";
  }
  return sportById(e.sport).tag;
}
