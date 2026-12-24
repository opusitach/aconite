import type { SportId } from "./types";

/** Общая статистика для владельца бота (/stats). Только числа: ни имён, ни Telegram ID */
export interface Stats {
  /** Сегодняшний день в часовом поясе владельца, YYYY-MM-DD */
  today: string;
  /** Первый посчитанный день; раньше посещения не записывались */
  since: string;
  /** Всего людей и сколько новых за 7 дней */
  total: number;
  newWeek: number;
  /** Открывали приложение сегодня и за 7 дней */
  visitedToday: number;
  visitedWeek: number;
  /** Посещения по дням, последний — сегодня. null — тогда ещё не считали */
  days: { day: string; people: number | null }[];
  /** Прошли настройку; доли дисциплин считаются от них */
  onboarded: number;
  sports: { id: SportId; people: number }[];
  /** Самые популярные команды и пилоты */
  teams: { id: string; name: string; people: number }[];
  /** Заблокировали бота (узнаём, когда не доходит сообщение) */
  blocked: number;
}
