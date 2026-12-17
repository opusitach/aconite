/**
 * Что и когда отправить пользователю. Чистые функции без базы и сети — их легко проверить.
 *
 * - Дайджест: каждый день в digest.time по времени пользователя — матчи на сегодня.
 * - Напоминание: за 15 мин / 1 ч / 3 ч до начала или утром (в digest.time) в день матча.
 *   По умолчанию (reminders.lead) — только о матчах выбранных команд и о сессиях F1;
 *   о любом другом событии — если напоминание включено на карточке события.
 *   Иначе при «все матчи дисциплины» бот засыпал бы десятками сообщений в день.
 * - Анонс выходных: в пятницу в 18:00 — матчи субботы и воскресенья.
 * - Результат: когда у матча выбранной команды появился итоговый счёт, а у сессии F1 — протокол
 *   (победитель или поул и места твоих пилотов). Выключается в профиле (resultNotify).
 *   Результаты старше RESULT_MAX_AGE_H часов после конца события не шлём.
 *
 * Окно отправки — WINDOW_MIN минут после нужного момента: если планировщик был выключен
 * дольше, устаревшее уже не шлём (дайджест в обед не нужен).
 */
import { sportById } from "@/lib/catalog";
import { matchesProfile, sportTag } from "@/lib/events";
import { isLang, messages, plural as pluralL, type Lang } from "@/lib/i18n";
import { isPickedRow } from "@/lib/f1-grid";
import { f1DriverName, f1Status } from "@/lib/results";
import { addDays, dayKey, formatDayLong, formatTime, zonedToUtc } from "@/lib/time";
import type { Profile, ReminderLead, SportEvent } from "@/lib/types";
import { escapeHtml } from "../telegram-bot";

export const WINDOW_MIN = 30;
const WEEKEND_TIME = "18:00";
const MAX_LINES = 25;
const RESULT_MAX_AGE_H = 12;

const LEAD_MIN: Record<Exclude<ReminderLead, "morning">, number> = { "15m": 15, "1h": 60, "3h": 180 };

/** Язык сообщений пользователя */
export const langOf = (p: Profile): Lang => (isLang(p.lang) ? p.lang : "ru");

const T = {
  ru: {
    events: (n: number) => `${n} ${pluralL("ru", n, ["событие", "события", "событий"])}`,
    more: (n: number) => `…и ещё ${n}`,
    inH: (h: number) => `через ${h} ч`,
    in1h: (m: number) => `через 1 ч${m >= 5 ? ` ${m} мин` : ""}`,
    inMin: (m: number) => `через ${m} мин`,
    at: (t: string) => `в ${t}`,
    todayAt: (t: string) => `Сегодня в <b>${t}</b>`,
    weekend: "Выходные",
    pens: "пен.",
    winner: (n: string) => `Победа — <b>${n}</b>`,
    pole: (n: string) => `Поул — <b>${n}</b>`,
    yours: "Твои",
  },
  en: {
    events: (n: number) => `${n} ${n === 1 ? "event" : "events"}`,
    more: (n: number) => `…and ${n} more`,
    inH: (h: number) => `in ${h} h`,
    in1h: (m: number) => `in 1 h${m >= 5 ? ` ${m} min` : ""}`,
    inMin: (m: number) => `in ${m} min`,
    at: (t: string) => `at ${t}`,
    todayAt: (t: string) => `Today at <b>${t}</b>`,
    weekend: "Weekend",
    pens: "pens",
    winner: (n: string) => `Winner — <b>${n}</b>`,
    pole: (n: string) => `Pole — <b>${n}</b>`,
    yours: "Yours",
  },
};

export interface Planned {
  kind: "digest" | "reminder" | "weekend" | "result";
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
function line(e: SportEvent, tz: string, lang: Lang): string {
  const time = formatTime(new Date(e.startsAt), tz);
  const tag = sportTag(e, lang);
  const title = e.sport === "f1" ? `${e.shortName ?? e.tournament}: ${e.title}` : e.title;
  return `<b>${time}</b> · ${escapeHtml(tag)} · ${escapeHtml(title)}`;
}

function list(events: SportEvent[], tz: string, lang: Lang): string {
  const lines = events.slice(0, MAX_LINES).map((e) => line(e, tz, lang));
  if (events.length > MAX_LINES) lines.push(T[lang].more(events.length - MAX_LINES));
  return lines.join("\n");
}

/** Дайджест на день key (для команды /today — и вне расписания) */
export function digestText(profile: Profile, events: SportEvent[], key: string, now: Date): string | null {
  const tz = profile.tz;
  const lang = langOf(profile);
  const today = eventsForProfile(profile, events).filter(
    (e) => dayKey(new Date(e.startsAt), tz) === key && new Date(e.startsAt).getTime() + e.durationMin * 60_000 > now.getTime(),
  );
  if (!today.length) return null;
  return `☀️ <b>${escapeHtml(formatDayLong(key, lang))}</b> — ${T[lang].events(today.length)}\n\n${list(today, tz, lang)}`;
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

function reminderText(e: SportEvent, tz: string, now: Date, lang: Lang): string {
  const t = T[lang];
  const start = new Date(e.startsAt);
  const min = Math.max(1, Math.round((start.getTime() - now.getTime()) / 60_000));
  const when =
    min >= 120 ? t.inH(Math.round(min / 60)) : min >= 60 ? t.in1h(min % 60) : t.inMin(min);
  const sub = [e.tournament, e.stage].filter(Boolean).join(" · ");
  return `⏰ <b>${escapeHtml(e.title)}</b> — ${when}, ${t.at(formatTime(start, tz))}\n${escapeHtml(messages(lang).sports[e.sport]?.name ?? sportById(e.sport).name)} · ${escapeHtml(sub)}`;
}

function morningText(e: SportEvent, tz: string, lang: Lang): string {
  const sub = [e.tournament, e.stage].filter(Boolean).join(" · ");
  return `📅 ${T[lang].todayAt(formatTime(new Date(e.startsAt), tz))}: <b>${escapeHtml(e.title)}</b>\n${escapeHtml(messages(lang).sports[e.sport]?.name ?? sportById(e.sport).name)} · ${escapeHtml(sub)}`;
}

/** «🏁 Ливерпуль 2:1 Тоттенхэм» или итог сессии F1 с местами твоих пилотов. null — итога ещё нет */
export function resultText(profile: Profile, e: SportEvent, lang: Lang): string | null {
  const r = e.result;
  const t = T[lang];
  const sportName = escapeHtml(messages(lang).sports[e.sport]?.name ?? sportById(e.sport).name);
  if (r?.kind === "score") {
    // Победитель (или ничья) есть только у завершённого матча: текущий счёт не шлём
    if (!r.winner || e.participants.length !== 2) return null;
    const [a, b] = e.participants.map((p) => escapeHtml(p.name));
    const pens = r.penalties ? ` (${t.pens} ${r.penalties[0]}:${r.penalties[1]})` : "";
    const sub = [e.tournament, e.stage].filter(Boolean).join(" · ");
    return `🏁 <b>${a} ${r.scores[0]}:${r.scores[1]} ${b}</b>${pens}\n${sportName} · ${escapeHtml(sub)}`;
  }
  if (r?.kind === "f1" && r.rows.length) {
    const rows = [...r.rows].sort((x, y) => x.pos - y.pos);
    const first = rows[0];
    const name = (driver: string, fallback: string) => escapeHtml(f1DriverName(driver, fallback, lang));
    const top = e.id.endsWith("-quali") ? t.pole(name(first.driver, first.name)) : t.winner(name(first.driver, first.name));
    const mine = rows
      .filter((x) => isPickedRow(profile.teams, x.driver, x.team))
      .map((x) => `${name(x.driver, x.name)} — ${x.status ? escapeHtml(f1Status(x.status, lang)) : `P${x.pos}`}`);
    const head = `🏁 <b>${escapeHtml(e.title)} · ${escapeHtml(e.shortName ?? e.tournament)}</b>`;
    return [head, top, mine.length ? `${t.yours}: ${mine.join(", ")}` : "", sportName].filter(Boolean).join("\n");
  }
  return null;
}

/** Все уведомления, которые пользователю пора отправить в момент now */
export function planNotifications(profile: Profile, events: SportEvent[], now: Date): Planned[] {
  if (!profile.onboarded) return [];
  const tz = profile.tz;
  const lang = langOf(profile);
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
      if (dayKey(start, tz) === today && digestDue && !digestSent) out.push({ kind: "reminder", key, html: morningText(e, tz, lang), eventId: e.id });
    } else if (now.getTime() >= start.getTime() - LEAD_MIN[lead] * 60_000) {
      out.push({ kind: "reminder", key, html: reminderText(e, tz, now, lang), eventId: e.id });
    }
  }

  // Результаты матчей выбранных команд и сессий F1
  if (profile.resultNotify !== false) {
    for (const e of eventsForProfile(profile, events)) {
      if (!e.result) continue;
      const mine = sportById(e.sport).wholeSeason || e.participants.some((p) => profile.teams.includes(p.id));
      if (!mine) continue;
      const end = new Date(e.startsAt).getTime() + e.durationMin * 60_000;
      if (now.getTime() - end > RESULT_MAX_AGE_H * 3600_000) continue;
      const html = resultText(profile, e, lang);
      if (html) out.push({ kind: "result", key: e.id, html, eventId: e.id });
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
        const body = days.map((d) => `<b>${escapeHtml(formatDayLong(d.k, lang))}</b>\n${list(d.list, tz, lang)}`).join("\n\n");
        out.push({ kind: "weekend", key: today, html: `🏟 <b>${T[lang].weekend}</b>\n\n${body}` });
      }
    }
  }
  return out;
}
