/**
 * Что и когда отправить пользователю. Чистые функции без базы и сети — их легко проверить.
 *
 * - Дайджест: каждый день в digest.time по времени пользователя — матчи на сегодня.
 * - Напоминание: за 15 мин / 1 ч / 3 ч до начала или утром (в digest.time) в день матча.
 *   По умолчанию (reminders.lead) — только о матчах выбранных команд и о сессиях F1;
 *   о любом другом событии — если напоминание включено на карточке события.
 *   Иначе при «все матчи дисциплины» бот засыпал бы десятками сообщений в день.
 * - Результат: когда у матча выбранной команды появился итоговый счёт, а у сессии F1 — протокол
 *   (победитель или поул и места твоих пилотов). Выключается в профиле («Итоги матчей», resultNotify)
 *   и не приходит в режиме «Без спойлеров» (showScores: false).
 *   Результаты старше RESULT_MAX_AGE_H часов после конца события не шлём.
 *
 * Окно отправки — WINDOW_MIN минут после нужного момента: если планировщик был выключен
 * дольше, устаревшее уже не шлём (дайджест в обед не нужен).
 */
import { sportById } from "@/lib/catalog";
import { eventDay, eventStatus, isOff, matchesProfile, sportTag } from "@/lib/events";
import { isLang, messages, plural as pluralL, type Lang } from "@/lib/i18n";
import { isPickedRow } from "@/lib/f1-grid";
import { f1DriverName, f1Status } from "@/lib/results";
import { dayKey, formatDayLong, formatTime, zonedToUtc } from "@/lib/time";
import type { Profile, ReminderLead, SportEvent } from "@/lib/types";
import { escapeHtml } from "../telegram-bot";

export const WINDOW_MIN = 30;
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
    inD: (d: number, h: number) => `через ${d} ${pluralL("ru", d, ["день", "дня", "дней"])}${h ? ` ${h} ч` : ""}`,
    inHM: (h: number, m: number) => `через ${h} ч${m ? ` ${m} мин` : ""}`,
    sameTime: "В это же время",
    later: "время позже",
    at: (t: string) => `в ${t}`,
    todayAt: (t: string) => `Сегодня в <b>${t}</b>`,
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
    inD: (d: number, h: number) => `in ${d} ${d === 1 ? "day" : "days"}${h ? ` ${h} h` : ""}`,
    inHM: (h: number, m: number) => `in ${h} h${m ? ` ${m} min` : ""}`,
    sameTime: "At the same time",
    later: "time TBC",
    at: (t: string) => `at ${t}`,
    todayAt: (t: string) => `Today at <b>${t}</b>`,
    pens: "pens",
    winner: (n: string) => `Winner — <b>${n}</b>`,
    pole: (n: string) => `Pole — <b>${n}</b>`,
    yours: "Yours",
  },
};

export interface Planned {
  kind: "digest" | "reminder" | "result";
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

/** События профиля пользователя, по времени начала. Перенесённых и отменённых здесь нет: бот о них не пишет */
export function eventsForProfile(profile: Profile, events: SportEvent[]): SportEvent[] {
  const teamSports = new Set(profile.teams.map((id) => profile.teamCache?.[id]?.sport).filter(Boolean) as string[]);
  return events
    .filter((e) => !isOff(e) && matchesProfile(e, profile, teamSports))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

/** «19:00 · АПЛ · Ливерпуль — Тоттенхэм» */
function line(e: SportEvent, tz: string, lang: Lang): string {
  const time = e.timeTbd ? T[lang].later : formatTime(new Date(e.startsAt), tz);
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
    (e) => dayKey(new Date(e.startsAt), tz) === key && eventStatus(e, now) !== "finished",
  );
  if (!today.length) return null;
  return `☀️ <b>${escapeHtml(formatDayLong(key, lang))}</b> — ${T[lang].events(today.length)}\n\n${list(today, tz, lang)}`;
}

/** Ближайшее ещё не начавшееся событие профиля (команда /next) и другие с тем же временем начала */
export function nextEvent(profile: Profile, events: SportEvent[], now: Date): { html: string; eventId: string } | null {
  const tz = profile.tz;
  const lang = langOf(profile);
  const t = T[lang];
  const future = eventsForProfile(profile, events).filter((e) => new Date(e.startsAt) > now);
  const e = future[0];
  if (!e) return null;
  const start = new Date(e.startsAt);
  const min = Math.max(1, Math.round((start.getTime() - now.getTime()) / 60_000));
  const when =
    min >= 1440 ? t.inD(Math.floor(min / 1440), e.timeTbd ? 0 : Math.floor((min % 1440) / 60)) : min >= 60 ? t.inHM(Math.floor(min / 60), min % 60) : t.inMin(min);
  const title = e.sport === "f1" ? `${e.shortName ?? e.tournament}: ${e.title}` : e.title;
  const sub = [messages(lang).sports[e.sport]?.name ?? sportById(e.sport).name, e.tournament, e.stage].filter(Boolean).join(" · ");
  const same = future.slice(1).filter((x) => x.startsAt === e.startsAt);
  const html = [
    `⏭ <b>${escapeHtml(title)}</b> — ${when}`,
    `${escapeHtml(formatDayLong(eventDay(e, tz), lang))}, <b>${e.timeTbd ? t.later : formatTime(start, tz)}</b>`,
    escapeHtml(sub),
    ...(same.length ? ["", `${t.sameTime}:`, list(same, tz, lang)] : []),
  ].join("\n");
  return { html, eventId: e.id };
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
    // Время не назначено — напомним, когда источник его пришлёт
    if (!lead || e.timeTbd) continue;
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
  if (profile.resultNotify !== false && profile.showScores !== false) {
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

  return out;
}
