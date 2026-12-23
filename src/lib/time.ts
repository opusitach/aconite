/**
 * Все времена событий хранятся в UTC, пересчёт в пояс пользователя — только при выводе.
 * Используем только Intl, без сторонних библиотек: DST учитывается автоматически.
 */

const pad = (n: number) => String(n).padStart(2, "0");

function partsInTz(date: Date, tz: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
    second: get("second"),
  };
}

/** Смещение пояса относительно UTC в минутах на указанный момент. */
export function tzOffsetMinutes(tz: string, date = new Date()): number {
  const p = partsInTz(date, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

export function offsetLabel(tz: string, date = new Date()): string {
  const m = tzOffsetMinutes(tz, date);
  const sign = m < 0 ? "−" : "+";
  const abs = Math.abs(m);
  const h = Math.floor(abs / 60);
  const mm = abs % 60;
  return `UTC${sign}${h}${mm ? ":" + pad(mm) : ""}`;
}

/** Локальное «настенное» время в поясе tz → момент в UTC. */
export function zonedToUtc(
  y: number,
  month: number,
  d: number,
  h: number,
  min: number,
  tz: string,
): Date {
  const guess = Date.UTC(y, month - 1, d, h, min);
  const off1 = tzOffsetMinutes(tz, new Date(guess));
  let t = guess - off1 * 60000;
  const off2 = tzOffsetMinutes(tz, new Date(t));
  if (off2 !== off1) t = guess - off2 * 60000;
  return new Date(t);
}

/** Ключ дня YYYY-MM-DD в поясе tz. */
export function dayKey(date: Date, tz: string): string {
  const p = partsInTz(date, tz);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

export function addDays(key: string, n: number): string {
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

/** Полдень дня-ключа в UTC — безопасная точка для форматирования названия дня. */
function keyToDate(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12));
}

export function formatTime(date: Date, tz: string): string {
  const p = partsInTz(date, tz);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

type Lang = "ru" | "en";
const LOCALE: Record<Lang, string> = { ru: "ru-RU", en: "en-GB" };

/** «Суббота, 14 марта» / «Saturday, 14 March» */
export function formatDayLong(key: string, lang: Lang = "ru"): string {
  const d = keyToDate(key);
  const wd = new Intl.DateTimeFormat(LOCALE[lang], { weekday: "long", timeZone: "UTC" }).format(d);
  return `${cap(wd)}, ${formatDayMonth(key, lang)}`;
}

/** «14 марта» / «14 March» */
export function formatDayMonth(key: string, lang: Lang = "ru"): string {
  return new Intl.DateTimeFormat(LOCALE[lang], { day: "numeric", month: "long", timeZone: "UTC" }).format(
    keyToDate(key),
  );
}

/** «Март» / «March» */
export function formatMonth(key: string, lang: Lang = "ru"): string {
  return cap(new Intl.DateTimeFormat(LOCALE[lang], { month: "long", timeZone: "UTC" }).format(keyToDate(key)));
}

/** «в среду, 18 марта» / «on Wednesday, 18 March» */
export function formatDayWithPreposition(key: string, lang: Lang = "ru"): string {
  const wd = new Intl.DateTimeFormat(LOCALE[lang], { weekday: "long", timeZone: "UTC" }).format(keyToDate(key));
  if (lang === "en") return `on ${wd}, ${formatDayMonth(key, lang)}`;
  const acc: Record<string, string> = { среда: "среду", пятница: "пятницу", суббота: "субботу" };
  const prep = wd === "вторник" ? "во" : "в";
  return `${prep} ${acc[wd] ?? wd}, ${formatDayMonth(key)}`;
}

const WD_SHORT: Record<Lang, string[]> = {
  ru: ["ВС", "ПН", "ВТ", "СР", "ЧТ", "ПТ", "СБ"],
  en: ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"],
};

/** «СБ 14» / «SAT 14» */
export function formatDayShort(key: string, lang: Lang = "ru"): string {
  const d = keyToDate(key);
  return `${WD_SHORT[lang][d.getUTCDay()]} ${d.getUTCDate()}`;
}

export function isWeekend(key: string): boolean {
  const wd = keyToDate(key).getUTCDay();
  return wd === 0 || wd === 6;
}

const DUR: Record<Lang, { d: string; h: string; m: string }> = {
  ru: { d: "Д", h: "Ч", m: "МИН" },
  en: { d: "D", h: "H", m: "MIN" },
};

/** «4 Ч 10 МИН» / «4 H 10 MIN» */
export function formatDuration(ms: number, lang: Lang = "ru"): string {
  const u = DUR[lang];
  const totalMin = Math.max(0, Math.round(ms / 60000));
  const d = Math.floor(totalMin / 1440);
  const h = Math.floor((totalMin % 1440) / 60);
  const m = totalMin % 60;
  if (d > 0) return `${d} ${u.d} ${h} ${u.h}`;
  if (h > 0) return m ? `${h} ${u.h} ${m} ${u.m}` : `${h} ${u.h}`;
  return `${m} ${u.m}`;
}

export function detectTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function pluralRu(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}
