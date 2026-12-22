import { eventSubtitle } from "./events";
import type { SportEvent } from "./types";

/** Дата в формате календарей: 20270314T150000Z */
export const calDate = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

export const calTitle = (e: SportEvent) => (e.sport === "f1" ? `${e.title} · ${e.tournament}` : e.title);

export const calEnd = (e: SportEvent) => new Date(new Date(e.startsAt).getTime() + e.durationMin * 60_000);

/** Google Календарь с заполненным событием — остаётся нажать «Сохранить» */
export function googleCalendarUrl(e: SportEvent): string {
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: calTitle(e),
    dates: `${calDate(new Date(e.startsAt))}/${calDate(calEnd(e))}`,
    details: eventSubtitle(e),
    ...(e.venue.city ? { location: e.venue.city } : {}),
  });
  return `https://calendar.google.com/calendar/render?${q}`;
}

/** iPhone и iPad: у Telegram — «ios», в обычном браузере — по его подписи (iPad называет себя Mac, но с тач-экраном) */
export function isApplePhone(telegramPlatform?: string): boolean {
  if (telegramPlatform && !/^web/.test(telegramPlatform)) return telegramPlatform === "ios";
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}
