/**
 * Разовая синхронизация источников. Запуск: npm run sync [-- openf1]
 */
import { closeDb } from "../src/server/db";
import { syncAll } from "../src/server/sync";

async function main() {
  console.log("Синхронизация источников (футбол — около 1,5 мин из-за лимита 10 запросов/мин)…");
  const started = Date.now();
  const results = await syncAll(process.argv.slice(2), (source) => console.log(`… ${source}`));
  for (const [source, r] of Object.entries(results)) {
    console.log(r.backup ? `⚠ ${source}: ${r.error}; взято из ${r.backup}: ${r.upserted}` : r.ok ? `✔ ${source}: ${r.upserted} событий, ${r.teams} команд` : `✘ ${source}: ${r.error}`);
  }
  console.log(`Готово за ${Math.round((Date.now() - started) / 1000)} с`);
  if (Object.values(results).some((r) => !r.ok)) process.exitCode = 1;
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(closeDb);
