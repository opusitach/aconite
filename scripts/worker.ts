/**
 * Планировщик: обновляет каждый источник со своим интервалом.
 *   киберспорт (PandaScore) — раз в час, футбол (football-data.org) — раз в 3 часа, F1 (Jolpica) — раз в сутки.
 * Интервал можно поменять в .env.local: SYNC_ESPORTS_MIN, SYNC_FOOTBALL_MIN, SYNC_F1_MIN (в минутах).
 * Когда источник обновлялся, берётся из журнала sync_runs, поэтому после перезапуска
 * планировщик не дёргает всё заново, а продолжает по расписанию. После ошибки — повтор через 15 мин.
 * Источники обновляются по очереди, не одновременно. Запуск: npm run worker. Дальше здесь появятся уведомления (этап 4).
 */
import { closeDb } from "../src/server/db";
import { sourceStates, syncSource } from "../src/server/sync";

const CHECK_EVERY_MS = 60_000;
let stopping = false;
let busy = false;
let timer: NodeJS.Timeout | undefined;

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
      log(r.ok ? `✔ ${s.adapter.source}: ${r.upserted} событий, ${r.teams} команд` : `✘ ${s.adapter.source}: ${r.error} (повтор через 15 мин)`);
    }
  } catch (err) {
    log(`✘ планировщик: ${err instanceof Error ? err.message || err.name : err}`);
  } finally {
    busy = false;
  }
}

async function stop() {
  stopping = true;
  clearInterval(timer);
  await closeDb();
  process.exit(0);
}

process.on("SIGINT", stop);
process.on("SIGTERM", stop);

async function main() {
  const states = await sourceStates();
  console.log("Планировщик запущен. Остановить: Ctrl+C");
  for (const s of states) {
    const next = s.dueAt.getTime() <= Date.now() ? "сейчас" : hm(s.dueAt);
    console.log(`  ${s.adapter.source.padEnd(18)} каждые ${every(s.intervalMin).padEnd(6)} следующее обновление: ${next}`);
  }
  await tick();
  timer = setInterval(tick, CHECK_EVERY_MS);
}

main().catch(async (err) => {
  console.error("Не удалось запустить планировщик:", err instanceof Error ? err.message || err.name : err);
  await closeDb();
  process.exit(1);
});
