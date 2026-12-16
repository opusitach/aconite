export type SportId = "football" | "f1" | "cs2" | "basketball" | "hockey" | "dota2";

export interface Team {
  id: string;
  sport: SportId;
  name: string;
  /** Короткая подпись для кружка-логотипа */
  short: string;
  /** Подпись под названием: лига или турниры */
  league: string;
  /** URL логотипа (из источника), если есть */
  logo?: string;
  /** logo — фотография: на весь кружок, а не эмблема с отступами */
  photo?: boolean;
  /** Цвет кружка и текста в нём (пилоты и команды F1) */
  color?: string;
  textColor?: string;
}

export interface Participant {
  id: string;
  name: string;
  short: string;
  /** URL логотипа из каталога команд, если есть */
  logo?: string;
}

/** Статус считается на клиенте по времени, но источник может прислать свой (перенос, отмена). */
export type EventStatus = "scheduled" | "live" | "finished" | "postponed" | "cancelled";

/**
 * Единая модель события (см. раздел 8 описания):
 * id, вид спорта, турнир, участники, время старта (UTC), статус, источник.
 */
export interface SportEvent {
  id: string;
  sport: SportId;
  title: string;
  tournament: string;
  /** Короткое имя этапа для компактных строк, например «Бахрейн» */
  shortName?: string;
  stage?: string;
  participants: Participant[];
  /** ISO-строка в UTC */
  startsAt: string;
  durationMin: number;
  status?: EventStatus;
  source: string;
  venue: { city: string; tz: string };
  /** Сегменты сессии, например Q1/Q2/Q3 у квалификации F1 */
  segments?: string[];
}

export type ReminderLead = "15m" | "1h" | "3h" | "morning";

export interface Profile {
  onboarded: boolean;
  /** Язык интерфейса и сообщений бота */
  lang: "ru" | "en";
  tz: string;
  tzAuto: boolean;
  sports: SportId[];
  teams: string[];
  /** Сведения о выбранных командах (каталог теперь на сервере, а профиль должен знать их вид спорта и имя) */
  teamCache: Record<string, Team>;
  f1All: boolean;
  digest: { enabled: boolean; time: string };
  reminders: { enabled: boolean; lead: ReminderLead };
  weekendAnnounce: boolean;
  /** Напоминание для конкретного события. null — выключено, отсутствует — по умолчанию */
  eventReminders: Record<string, ReminderLead | null>;
}
