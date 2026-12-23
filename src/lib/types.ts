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
  /** Точное время ещё не назначено: в startsAt верна только дата (по UTC) */
  timeTbd?: boolean;
  durationMin: number;
  status?: EventStatus;
  source: string;
  venue: { city: string; tz: string };
  /** Сегменты сессии, например Q1/Q2/Q3 у квалификации F1 */
  segments?: string[];
  /** Результат: счёт матча (в том числе текущий) или протокол сессии F1 */
  result?: EventResult;
}

/** Событие для календаря на несколько месяцев: только то, что нужно для отметки дня и строки списка */
export type CalendarEvent = Pick<SportEvent, "id" | "sport" | "title" | "tournament" | "shortName" | "startsAt" | "timeTbd" | "status"> & {
  participants: Pick<Participant, "id">[];
};

/** Счёт матча: scores — по участникам в порядке participants (голы или выигранные карты) */
export interface ScoreResult {
  kind: "score";
  scores: [number, number];
  /** id победителя или "draw". Храним только итоговый счёт; без победителя — старые данные, не показываем */
  winner?: string;
  /** Серия пенальти (футбол) */
  penalties?: [number, number];
}

/** Строка протокола F1 */
export interface F1ResultRow {
  pos: number;
  /** Наш id пилота или driverId Jolpica — по нему находим пилота в составе (src/lib/f1-grid.ts) */
  driver: string;
  code: string;
  /** Имя из источника (латиницей) — на случай пилота не из состава */
  name: string;
  /** Наш id команды (совпадает с constructorId Jolpica) */
  team: string;
  /** Время/отставание гонки или лучший круг квалификации */
  time?: string;
  points?: number;
  /** Сход, дисквалификация и т. п. */
  status?: string;
}

export interface F1Result {
  kind: "f1";
  rows: F1ResultRow[];
}

export type EventResult = ScoreResult | F1Result;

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
  /** Показывать счёт и протоколы F1. false — режим «Без спойлеров»: счёт по кнопке на карточке, итоги от бота не приходят */
  showScores: boolean;
  /** «Итоги матчей»: сообщение бота о результате матча выбранной команды и сессии F1 */
  resultNotify: boolean;
  /** Тема оформления: светлая, тёмная или по времени суток (src/lib/theme.ts) */
  theme: "light" | "dark" | "auto";
  /** Напоминание для конкретного события. null — выключено, отсутствует — по умолчанию */
  eventReminders: Record<string, ReminderLead | null>;
}
