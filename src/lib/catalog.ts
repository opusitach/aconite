import { tzCity } from "./timezones";
import type { SportId, Team, ReminderLead } from "./types";

export interface SportInfo {
  id: SportId;
  name: string;
  hint: string;
  tag: string;
  available: boolean;
  /** Выбор «весь чемпионат» вместо команд */
  wholeSeason?: boolean;
  /** Вкладки лиг на шаге «Команды» (названия совпадают с турнирами в данных) */
  leagues?: string[];
}

export const SPORTS: SportInfo[] = [
  {
    id: "football",
    name: "Футбол",
    hint: "АПЛ, Ла Лига, ЛЧ",
    tag: "ФУТБОЛ",
    available: true,
    leagues: ["АПЛ", "Ла Лига", "Бундеслига", "Серия А", "Лига 1", "Лига чемпионов"],
  },
  { id: "f1", name: "Формула 1", hint: "Весь сезон", tag: "F1", available: true, wholeSeason: true },
  { id: "cs2", name: "CS2", hint: "Киберспорт", tag: "CS2", available: true },
  { id: "basketball", name: "Баскетбол", hint: "NBA, Евролига", tag: "NBA", available: false },
  { id: "hockey", name: "Хоккей", hint: "КХЛ, NHL", tag: "ХОККЕЙ", available: false },
  { id: "dota2", name: "Dota 2", hint: "Киберспорт", tag: "DOTA", available: true },
];

/** Дисциплины, которые сейчас можно выбрать (есть данные) */
export const isAvailable = (id: SportId) => SPORTS.some((s) => s.id === id && s.available);

export const sportById = (id: SportId) => SPORTS.find((s) => s.id === id)!;

/** Мок-каталог: команды мок-событий. Для дисциплин с адаптером каталог берётся из БД (/api/teams). */
export const TEAMS: Team[] = [
  { id: "spartak", sport: "football", name: "Спартак", short: "СП", league: "РПЛ" },
  { id: "zenit", sport: "football", name: "Зенит", short: "ЗЕН", league: "РПЛ" },
  { id: "cska", sport: "football", name: "ЦСКА", short: "ЦСКА", league: "РПЛ" },
  { id: "krasnodar", sport: "football", name: "Краснодар", short: "КРД", league: "РПЛ" },
  { id: "spirit", sport: "cs2", name: "Team Spirit", short: "TS", league: "BLAST, IEM, Major" },
  { id: "navi", sport: "cs2", name: "NAVI", short: "NAVI", league: "BLAST, IEM, Major" },
  { id: "g2", sport: "cs2", name: "G2", short: "G2", league: "BLAST, IEM, Major" },
  { id: "faze", sport: "cs2", name: "FaZe", short: "FZ", league: "BLAST, IEM, Major" },
  { id: "lakers", sport: "basketball", name: "Lakers", short: "LAL", league: "NBA" },
  { id: "celtics", sport: "basketball", name: "Celtics", short: "BOS", league: "NBA" },
];

export const teamById = (id: string) => TEAMS.find((t) => t.id === id);

export interface TzOption {
  tz: string;
  city: string;
}

export const TIMEZONES: TzOption[] = [
  { tz: "Europe/Moscow", city: "Москва" },
  { tz: "Europe/Belgrade", city: "Белград" },
  { tz: "Asia/Dubai", city: "Дубай" },
  { tz: "Europe/Prague", city: "Прага" },
  { tz: "Europe/Berlin", city: "Берлин" },
  { tz: "Europe/London", city: "Лондон" },
  { tz: "Europe/Istanbul", city: "Стамбул" },
  { tz: "Asia/Yerevan", city: "Ереван" },
  { tz: "Asia/Tbilisi", city: "Тбилиси" },
  { tz: "Asia/Almaty", city: "Алматы" },
  { tz: "Asia/Tashkent", city: "Ташкент" },
  { tz: "Asia/Yekaterinburg", city: "Екатеринбург" },
  { tz: "Asia/Novosibirsk", city: "Новосибирск" },
  { tz: "Asia/Vladivostok", city: "Владивосток" },
  { tz: "Asia/Bangkok", city: "Бангкок" },
  { tz: "Asia/Bahrain", city: "Бахрейн" },
  { tz: "America/New_York", city: "Нью-Йорк" },
  { tz: "America/Los_Angeles", city: "Лос-Анджелес" },
  { tz: "UTC", city: "UTC" },
];

/** Город часового пояса на языке интерфейса (полный словарь — в timezones.ts) */
export function cityForTz(tz: string, lang: "ru" | "en" = "ru"): string {
  if (lang === "en") return tzCity(tz, "en");
  return TIMEZONES.find((t) => t.tz === tz)?.city ?? tzCity(tz);
}

export const REMINDER_LEADS: { id: ReminderLead; label: string; short: string }[] = [
  { id: "15m", label: "За 15 мин", short: "ЗА 15 МИН" },
  { id: "1h", label: "За 1 ч", short: "ЗА 1 Ч" },
  { id: "3h", label: "За 3 ч", short: "ЗА 3 Ч" },
  { id: "morning", label: "Утром в день матча", short: "УТРОМ" },
];
