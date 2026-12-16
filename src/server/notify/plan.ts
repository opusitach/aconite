/**
 * Что и когда отправить пользователю. Чистые функции без базы и сети — их легко проверить.
 *
 * - Дайджест: каждый день в digest.time по времени пользователя — матчи на сегодня.
 * - Напоминание: за 15 мин / 1 ч / 3 ч до начала или утром (в digest.time) в день матча.
 *   По умолчанию (reminders.lead) — только о матчах выбранных команд и о сессиях F1;
 *   о любом другом событии — если напоминание включено на карточке события.
 *   Иначе при «все матчи дисциплины» бот засыпал бы десятками сообщений в день.
 * - Анонс выходных: в пятницу в 18:00 — матчи субботы и воскресенья.
 *
 * Окно отправки — WINDOW_MIN минут после нужного момента: если планировщик был выключен
 * дольше, устаревшее уже не шлём (дайджест в обед не нужен).
 */
import { sportById } from "@/lib/catalog";
import { matchesProfile, sportTag } from "@/lib/events";
import { addDays, dayKey, formatDayLong, formatTime, zonedToUtc } from "@/lib/time";
import type { Profile, ReminderLead, SportEvent } from "@/lib/types";
import { escapeHtml } from "../telegram-bot";

export const WINDOW_MIN = 30;
const WEEKEND_TIME = "18:00";
const MAX_LINES = 25;

const LEAD_MIN: Record<Exclude<ReminderLead, "morning">, number> = { "15m": 15, "1h": 60, "3h": 180 };

export interface Planned {
  kind: "digest" | "reminder" | "weekend";
  /** Уникален для пользователя в пределах kind: повторно не отправится */
  key: string;
  html: string;
  /** Событие, если сообщение про одно событие (для кнопки «Открыть матч») */
  eventId?: string;
}

/** Момент «HH:MM по времени пользователя» в день key */
function localMoment(key: string, hhmm: string, tz: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  const [h, min] = (/^\d{1,2}:\d{2}$/.test(hhmm) ? hhmm : "09:00").split(":").map(Number);
  return zonedToUtc(y, m, d, h, min, tz);
}

const inWindow = (now: Date, at: Date) => now >= at && now.getTime() < at.getTime() + WINDOW_MIN * 60_000;

/** События профиля пользователя, по времени начала */
export function eventsForProfile(profile: Profile, events: SportEvent[]): SportEvent[] {
  const teamSports = new Set(profile.teams.map((id) => profile.teamCache?.[id]?.sport).filter(Boolean) as string[]);
  return events
    .filter((e) => e.status !== "cancelled" && matchesProfile(e, profile, teamSports))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

/** «19:00 · АПЛ · Ливерпуль — Тоттенхэм» */
function line(e: SportEvent, tz: string): string {
  const time = formatTime(new Date(e.startsAt), tz);
  const tag = sportTag(e);
  const title = e.sport === "f1" ? `${e.shortName ?? e.tournament}: ${e.title}` : e.title;
  return `<b>${time}</b> · ${escapeHtml(tag)} · ${escapeHtml(title)}`;
}

function list(events: SportEvent[], tz: string): string {
  const lines = events.slice(0, MAX_LINES).map((e) => line(e, tz));
  if (events.length > MAX_LINES) lines.push(`…и ещё ${events.length - MAX_LINES}`);
  return lines.join("\n");
}

const plural = (n: number, one: string, few: string, many: string) => {
  const m10 = n % 10, m100 = n % 100;
  return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? few : many;
};

/** Дайджест на день key (для команды /today — и вне расписания) */
export function digestText(profile: Profile, events: SportEvent[], key: string, now: Date): string | null {
  const tz = profile.tz;
  const today = eventsForProfile(profile, events).filter(
    (e) => dayKey(new Date(e.startsAt), tz) === key && new Date(e.startsAt).getTime() + e.durationMin * 60_000 > now.getTime(),
  );
  if (!today.length) return null;
  const n = today.length;
  return `☀️ <b>${escapeHtml(formatDayLong(key))}</b> — ${n} ${plural(n, "событие", "события", "событий")}\n\n${list(today, tz)}`;
}

function leadFor(profile: Profile, e: SportEvent): ReminderLead | null {
  const own = profile.eventReminders?.[e.id];
  if (own === null) return null; // выключено на карточке события
  if (own) return own;
  if (!profile.reminders?.enabled) return null;
  // По умолчанию — только «свои» события: матчи выбранных команд и F1
  const mine = sportById(e.sport).wholeSeason || e.participants.some((p) => profile.teams.includes(p.id));
  return mine ? profile.reminders.lead : null;
}

function reminderText(e: SportEvent, tz: string, now: Date): string {
  const start = new Date(e.startsAt);
  const min = Math.max(1, Math.round((start.getTime() - now.getTime()) / 60_000));
  const when =
    min >= 120 ? `через ${Math.round(min / 60)} ч` : min >= 60 ? `через 1 ч${min % 60 >= 5 ? ` ${min % 60} мин` : ""}` : `через ${min} мин`;
  const sub = [e.tournament, e.stage].filter(Boolean).join(" · ");
  return `⏰ <b>${escapeHtml(e.title)}</b> — ${when}, в ${formatTime(start, tz)}\n${escapeHtml(sportById(e.sport).name)} · ${escapeHtml(sub)}`;
}

function morningText(e: SportEvent, tz: string): string {
  const sub = [e.tournament, e.stage].filter(Boolean).join(" · ");
  return `📅 Сегодня в <b>${formatTime(new Date(e.startsAt), tz)}</b>: <b>${escapeHtml(e.title)}</b>\n${escapeHtml(sportById(e.sport).name)} · ${escapeHtml(sub)}`;
}

/** Все уведомления, которые пользователю пора отправить в момент now */
export function planNotifications(profile: Profile, events: SportEvent[], now: Date): Planned[] {
  if (!profile.onboarded) return [];
  const tz = profile.tz;
  const today = dayKey(now, tz);
  const out: Planned[] = [];
  const digestTime = profile.digest?.time ?? "09:00";
  const digestDue = inWindow(now, localMoment(today, digestTime, tz));

  // Дайджест
  let digestSent = false;
  if (profile.digest?.enabled && digestDue) {
    const html = digestText(profile, events, today, now);
    if (html) {
      out.push({ kind: "digest", key: today, html });
      digestSent = true;
    }
  }

  // Напоминания
  for (const e of eventsForProfile(profile, events)) {
    const lead = leadFor(profile, e);
    if (!lead) continue;
    const start = new Date(e.startsAt);
    if (start <= now) continue;
    // В ключе время начала: если матч перенесли, напомним заново о новом времени
    const key = `${e.id}@${e.startsAt}:${lead}`;
    if (lead === "morning") {
      // Утром в день матча; если пришёл дайджест, матч уже в нём
      if (dayKey(start, tz) === today && digestDue && !digestSent) out.push({ kind: "reminder", key, html: morningText(e, tz), eventId: e.id });
    } else if (now.getTime() >= start.getTime() - LEAD_MIN[lead] * 60_000) {
      out.push({ kind: "reminder", key, html: reminderText(e, tz, now), eventId: e.id });
    }
  }

  // Анонс выходных: пятница, 18:00
  const [y, m, d] = today.split("-").map(Number);
  const isFriday = new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 5;
  if (profile.weekendAnnounce && isFriday) {
    if (inWindow(now, localMoment(today, WEEKEND_TIME, tz))) {
      const sat = addDays(today, 1), sun = addDays(today, 2);
      const days = [sat, sun]
        .map((k) => ({ k, list: eventsForProfile(profile, events).filter((e) => dayKey(new Date(e.startsAt), tz) === k) }))
        .filter((d) => d.list.length);
      if (days.length) {
        const body = days.map((d) => `<b>${escapeHtml(formatDayLong(d.k))}</b>\n${list(d.list, tz)}`).join("\n\n");
        out.push({ kind: "weekend", key: today, html: `🏟 <b>Выходные</b>\n\n${body}` });
      }
    }
  }
  return out;
}
