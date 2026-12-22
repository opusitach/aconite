/**
 * Рассылка уведомлений: раз в минуту планировщик (npm run worker) вызывает notifyTick().
 * Каждое уведомление сначала записывается в журнал notifications (ключ уникален),
 * и только если записалось — отправляется. Так одно и то же не уходит дважды ни при
 * повторном проходе, ни после перезапуска. Если отправить не удалось, запись удаляется,
 * и через минуту будет новая попытка (пока не закончится окно отправки).
 */
import type { Profile, SportEvent } from "@/lib/types";
import { db } from "../db";
import { listEvents } from "../events-repo";
import { appUrl, sendMessage, TelegramError, type InlineButton } from "../telegram-bot";
import { langOf, planNotifications, type Planned } from "./plan";

interface UserRow {
  telegram_id: string;
  profile: Profile;
}

/** Пользователи, которым можно писать: с профилем, не заблокировавшие бота и без паузы (/mute) */
export async function activeUsers(): Promise<UserRow[]> {
  const { rows } = await db().query<UserRow>(
    `SELECT telegram_id, profile FROM users
     WHERE profile IS NOT NULL AND blocked_at IS NULL AND (profile->>'onboarded')::boolean
       AND (muted_until IS NULL OR muted_until <= now())`,
  );
  return rows;
}

/** События, о которых может пойти речь: от начавшихся за последние сутки (их результаты
 *  приходят с опозданием — F1 обновляется раз в 6 ч) до +4 суток вперёд */
export async function upcomingEvents(now = new Date(), lang: "ru" | "en" = "ru"): Promise<SportEvent[]> {
  const events = await listEvents(new Date(now.getTime() - 24 * 3600_000), new Date(now.getTime() + 4 * 24 * 3600_000), lang);
  // Демо-события (npm run demo:results) только для экранов — бот о них не пишет
  return events.filter((e) => !e.id.startsWith("demo-"));
}

/** События для /next: источники отдают матчи на 3 недели вперёд, F1 — весь сезон, между сезонами пауза до 4 месяцев */
export async function futureEvents(now: Date, lang: "ru" | "en"): Promise<SportEvent[]> {
  const events = await listEvents(now, new Date(now.getTime() + 150 * 24 * 3600_000), lang);
  return events.filter((e) => !e.id.startsWith("demo-"));
}

export async function markBlocked(userId: number | string) {
  await db().query("UPDATE users SET blocked_at = now() WHERE telegram_id = $1", [userId]);
}

/** Кнопка «Открыть» — расписание или конкретный матч в мини-приложении */
export async function openButtons(eventId?: string, lang: "ru" | "en" = "ru"): Promise<InlineButton[][] | undefined> {
  const base = await appUrl();
  if (!base) return undefined;
  const url = eventId ? `${base}/event/${encodeURIComponent(eventId)}` : base;
  const text = lang === "en" ? (eventId ? "Open event" : "Open schedule") : eventId ? "Открыть матч" : "Открыть расписание";
  return [[{ text, web_app: { url } }]];
}

async function deliver(userId: number, n: Planned, lang: "ru" | "en"): Promise<"sent" | "dup" | "blocked" | "failed" | "deleted"> {
  try {
    const { rowCount } = await db().query(
      "INSERT INTO notifications (user_id, kind, key) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
      [userId, n.kind, n.key],
    );
    if (!rowCount) return "dup";
  } catch (err) {
    // Нарушен внешний ключ: пользователь удалил профиль, пока шёл проход. Остальным рассылку не срываем
    if ((err as { code?: string }).code === "23503") return "deleted";
    throw err;
  }
  try {
    await sendMessage(userId, n.html, await openButtons(n.eventId, lang));
    return "sent";
  } catch (err) {
    if (err instanceof TelegramError && err.forbidden) {
      await markBlocked(userId);
      return "blocked";
    }
    // Сеть или Telegram недоступны — снимаем отметку, попробуем на следующем проходе
    await db().query("DELETE FROM notifications WHERE user_id = $1 AND kind = $2 AND key = $3", [userId, n.kind, n.key]);
    console.error(`[notify] не отправлено ${n.kind} пользователю ${userId}:`, err instanceof Error ? err.message : err);
    return "failed";
  }
}

export interface TickStats {
  users: number;
  sent: number;
  blocked: number;
  failed: number;
}

export async function notifyTick(now = new Date()): Promise<TickStats> {
  const stats: TickStats = { users: 0, sent: 0, blocked: 0, failed: 0 };
  const users = await activeUsers();
  stats.users = users.length;
  if (!users.length) return stats;
  // События на каждом нужном языке — загружаем один раз за проход
  const byLang = new Map<string, Promise<SportEvent[]>>();
  const eventsIn = (lang: "ru" | "en") => {
    if (!byLang.has(lang)) byLang.set(lang, upcomingEvents(now, lang));
    return byLang.get(lang)!;
  };
  for (const u of users) {
    const id = Number(u.telegram_id);
    let planned: Planned[];
    try {
      planned = planNotifications(u.profile, await eventsIn(langOf(u.profile)), now);
    } catch (err) {
      console.error(`[notify] профиль пользователя ${id} не разобран:`, err instanceof Error ? err.message : err);
      continue;
    }
    for (const n of planned) {
      const r = await deliver(id, n, langOf(u.profile));
      if (r === "sent") stats.sent++;
      if (r === "failed") stats.failed++;
      if (r === "deleted") break;
      if (r === "blocked") {
        stats.blocked++;
        break;
      }
    }
  }
  return stats;
}

/** Журнал старше 30 дней больше не нужен: ключи содержат даты и время начала */
export async function pruneNotifications() {
  await db().query("DELETE FROM notifications WHERE sent_at < now() - interval '30 days'");
}
