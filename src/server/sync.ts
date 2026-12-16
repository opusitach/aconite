import { footballData } from "./adapters/football-data";
import { jolpicaF1 } from "./adapters/jolpica-f1";
import { pandaScore } from "./adapters/pandascore";
import type { Adapter } from "./adapters/types";
import { db } from "./db";
import { upsertEvents } from "./events-repo";
import { upsertTeams } from "./teams-repo";

/** Все подключённые адаптеры. */
export const ADAPTERS: Adapter[] = [jolpicaF1, footballData, pandaScore];

export interface SyncResult {
  ok: boolean;
  upserted: number;
  teams: number;
  error?: string;
}

/** Синхронизирует один источник и пишет результат в sync_runs. Ошибка одного источника не роняет остальные. */
export async function syncSource(adapter: Adapter): Promise<SyncResult> {
  const { rows } = await db().query<{ id: string }>(
    "INSERT INTO sync_runs (source) VALUES ($1) RETURNING id",
    [adapter.source],
  );
  const runId = rows[0].id;
  try {
    const { events, teams = [] } = await adapter.fetch();
    const teamCount = await upsertTeams(adapter.source, teams);
    const upserted = await upsertEvents(events);
    // Будущие события, которых источник больше не отдаёт (матч убран из выборки или удалён), — чистим.
    // При пустом ответе ничего не трогаем: это скорее сбой источника, чем пустое расписание.
    if (events.length) {
      await db().query("DELETE FROM events WHERE source = $1 AND starts_at > now() AND NOT (id = ANY($2))", [
        adapter.source,
        events.map((e) => e.id),
      ]);
    }
    await db().query("UPDATE sync_runs SET finished_at = now(), ok = true, upserted = $2 WHERE id = $1", [runId, upserted]);
    return { ok: true, upserted, teams: teamCount };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    await db().query("UPDATE sync_runs SET finished_at = now(), ok = false, error = $2 WHERE id = $1", [runId, error]);
    return { ok: false, upserted: 0, teams: 0, error };
  }
}

export async function syncAll(only?: string[], onStart?: (source: string) => void) {
  const results: Record<string, SyncResult> = {};
  for (const a of ADAPTERS) {
    if (only?.length && !only.some((s) => a.source.toLowerCase().includes(s.toLowerCase()))) continue;
    onStart?.(a.source);
    results[a.source] = await syncSource(a);
  }
  return results;
}
