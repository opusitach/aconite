/**
 * Планировщик: обновляет каждый источник со своим интервалом.
 *   киберспорт (PandaScore) — раз в час, футбол (football-data.org) — раз в 3 часа, F1 (OpenF1, запасной — Jolpica) — раз в час.
 * Интервал можно поменять в .env.local: SYNC_ESPORTS_MIN, SYNC_FOOTBALL_MIN, SYNC_F1_MIN (в минутах).
 * Когда источник обновлялся, берётся из журнала sync_runs, поэтому после перезапуска
 * планировщик не дёргает всё заново, а продолжает по расписанию. После ошибки — повтор через 15 мин.
 * Источники обновляются по очереди, не одновременно.
 *
 * Здесь же работает бот: отвечает на команды (/start, /today, /next, /mute, /language, /help…) и раз в минуту
 * рассылает дайджесты, напоминания и результаты (src/server/notify). Раз в сутки чистит журнал уведомлений.
 * Запуск: npm run worker. Должен быть запущен ровно один экземпляр.
 */
import type { PoolClient } from "pg";
import { closeDb, db } from "../src/server/db";
import { runBot } from "../src/server/notify/bot";
import { notifyTick, pruneNotifications } from "../src/server/notify/run";
import { sourceStates, syncSource } from "../src/server/sync";

const CHECK_EVERY_MS = 60_000;
/** Журнал уведомлений хранится 30 дней (docs/privacy.md): чистим при запуске и дальше раз в сутки */
const PRUNE_EVERY_MS = 24 * 3600_000;
let stopping = false;
let busy = false;
let notifying = false;
let timer: NodeJS.Timeout | undefined;
let notifyTimer: NodeJS.Timeout | undefined;
let pruneTimer: NodeJS.Timeout | undefined;
const hasBot = Boolean(process.env.TELEGRAM_BOT_TOKEN);
/** Номер блокировки PostgreSQL «планировщик запущен»: второй экземпляр её не получит */
const LOCK_ID = 727_001;
let lockClient: PoolClient | undefined;

const hm = (d: Date) => d.toLocaleString("ru-RU", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });
const log = (msg: string) => console.log(`[${hm(new Date())}] ${msg}`);
const every = (min: number) => (min % 60 === 0 ? `${min / 60} ч` : `${min} мин`);

async function tick() {
  if (busy || stopping) return;
  busy = true;
  try {
    for (const s of await sourceStates()) {
      if (stopping) break;
      if (s.dueAt.getTime() > Date.now()) continue;
      log(`… ${s.adapter.source}`);
      const r = await syncSource(s.adapter);
      if (r.backup) log(`⚠ ${s.adapter.source}: ${r.error}; взято из ${r.backup}: ${r.upserted} (повтор через 15 мин)`);
      else log(r.ok ? `✔ ${s.adapter.source}: ${r.upserted} событий, ${r.teams} команд` : `✘ ${s.adapter.source}: ${r.error} (повтор через 15 мин)`);
    }
  } catch (err) {
    log(`✘ планировщик: ${err instanceof Error ? err.message || err.name : err}`);
  } finally {
    busy = false;
  }
}

async function notify() {
  if (notifying || stopping) return;
  notifying = true;
  try {
    const s = await notifyTick();
    if (s.sent || s.blocked || s.failed)
      log(`✉ уведомления: отправлено ${s.sent}${s.failed ? `, не ушло ${s.failed}` : ""}${s.blocked ? `, заблокировали бота ${s.blocked}` : ""}`);
  } catch (err) {
    log(`✘ уведомления: ${err instanceof Error ? err.message || err.name : err}`);
  } finally {
    notifying = false;
  }
}

async function prune() {
  try {
    await pruneNotifications();
  } catch (err) {
    log(`✘ очистка журнала уведомлений: ${err instanceof Error ? err.message || err.name : err}`);
  }
}

async function stop() {
  stopping = true;
  clearInterval(timer);
  clearInterval(notifyTimer);
  clearInterval(pruneTimer);
  lockClient?.release();
  await closeDb();
  process.exit(0);
}

process.on("SIGINT", stop);
process.on("SIGTERM", stop);

async function main() {
  // Ровно один планировщик: два экземпляра отвечали бы на команды и слали уведомления дважды.
  // Блокировка держится, пока открыто подключение, и снимается сама, если процесс упал.
  lockClient = await db().connect();
  const { rows } = await lockClient.query<{ ok: boolean }>("SELECT pg_try_advisory_lock($1) AS ok", [LOCK_ID]);
  if (!rows[0].ok) {
    console.error("Планировщик уже запущен в другом окне — второй не нужен. Это окно можно закрыть.");
    lockClient.release();
    await closeDb();
    process.exit(3); // npm run up по этому коду не перезапускает
  }
  const states = await sourceStates();
  console.log("Планировщик запущен. Остановить: Ctrl+C");
  for (const s of states) {
    const next = s.dueAt.getTime() <= Date.now() ? "сейчас" : hm(s.dueAt);
    console.log(`  ${s.adapter.source.padEnd(18)} каждые ${every(s.intervalMin).padEnd(6)} следующее обновление: ${next}`);
  }
  if (hasBot) {
    console.log("  Бот: команды /start, /today, /next, /mute, /language, /help; уведомления проверяются каждую минуту");
    void runBot(() => !stopping, log);
    await prune();
    pruneTimer = setInterval(prune, PRUNE_EVERY_MS);
    await notify();
    notifyTimer = setInterval(notify, CHECK_EVERY_MS);
  } else {
    console.log("  Бот выключен: нет TELEGRAM_BOT_TOKEN в .env.local");
  }
  await tick();
  timer = setInterval(tick, CHECK_EVERY_MS);
}

main().catch(async (err) => {
  console.error("Не удалось запустить планировщик:", err instanceof Error ? err.message || err.name : err);
  await closeDb();
  process.exit(1);
});
