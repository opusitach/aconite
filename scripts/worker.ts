/**
 * Планировщик (первая версия): периодически синхронизирует источники.
 * Запуск: npm run worker. Интервал — SYNC_INTERVAL_MIN (по умолчанию 360 мин = 6 ч).
 * Дальше здесь же появятся дайджесты и напоминания (этап 4).
 */
import { closeDb } from "../src/server/db";
import { syncAll } from "../src/server/sync";

const intervalMin = Number(process.env.SYNC_INTERVAL_MIN) || 360;
let stopping = false;
let timer: NodeJS.Timeout | undefined;

async function tick() {
  const started = new Date();
  const results = await syncAll().catch((err) => {
    console.error(`[${started.toISOString()}] sync crashed:`, err);
    return {};
  });
  for (const [source, r] of Object.entries(results)) {
    console.log(`[${started.toISOString()}] ${r.ok ? "✔" : "✘"} ${source}: ${r.ok ? `${r.upserted} событий` : r.error}`);
  }
  if (!stopping) timer = setTimeout(tick, intervalMin * 60_000);
}

async function stop() {
  stopping = true;
  clearTimeout(timer);
  await closeDb();
  process.exit(0);
}

process.on("SIGINT", stop);
process.on("SIGTERM", stop);

console.log(`Планировщик запущен, синхронизация каждые ${intervalMin} мин`);
void tick();
