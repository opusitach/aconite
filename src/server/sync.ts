import { footballData } from "./adapters/football-data";
import { openF1 } from "./adapters/openf1";
import { pandaScore } from "./adapters/pandascore";
import type { Adapter } from "./adapters/types";
import { db } from "./db";
import { fillEvents, upsertEvents } from "./events-repo";
import { upsertTeams } from "./teams-repo";

/** Все подключённые адаптеры. */
export const ADAPTERS: Adapter[] = [openF1, footballData, pandaScore];

export interface SyncResult {
  ok: boolean;
  upserted: number;
  teams: number;
  error?: string;
  /** Основной источник не ответил, данные взяты из запасного */
  backup?: string;
}

const errText = (err: unknown) => (err instanceof Error ? err.message : String(err));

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
      await db().query("DELETE FROM events WHERE source = ANY($1) AND starts_at > now() AND NOT (id = ANY($2))", [
        [adapter.source, ...(adapter.backup ? [adapter.backup.source] : [])],
        events.map((e) => e.id),
      ]);
    }
    await db().query("UPDATE sync_runs SET finished_at = now(), ok = true, upserted = $2 WHERE id = $1", [runId, upserted]);
    return { ok: true, upserted, teams: teamCount };
  } catch (err) {
    let error = errText(err);
    let filled: number | undefined;
    // Запасной источник только дополняет: недостающие события и протоколы. Время и отмены основного он не трогает
    // и ничего не удаляет. В журнале остаётся ошибка, поэтому основной попробуем снова через 15 минут.
    if (adapter.backup) {
      try {
        filled = await fillEvents((await adapter.backup.fetch()).events);
      } catch (err2) {
        error += `; ${adapter.backup.source}: ${errText(err2)}`;
      }
    }
    await db().query("UPDATE sync_runs SET finished_at = now(), ok = false, error = $2 WHERE id = $1", [runId, error]);
    if (filled !== undefined) return { ok: true, upserted: filled, teams: 0, error, backup: adapter.backup!.source };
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

/** После неудачи пробуем снова не позже чем через столько минут */
const RETRY_AFTER_FAIL_MIN = 15;

/** Интервал обновления источника: SYNC_<KEY>_MIN из окружения или значение адаптера */
export function intervalFor(a: Adapter): number {
  const env = Number(process.env[`SYNC_${a.key.toUpperCase()}_MIN`]);
  return env > 0 ? env : a.intervalMin;
}

export interface SourceState {
  adapter: Adapter;
  intervalMin: number;
  /** Конец последней попытки и её результат (null — ни разу не синхронизировался) */
  last: { at: Date; ok: boolean } | null;
  /** Когда пора обновлять */
  dueAt: Date;
}

/** Состояние источников по журналу sync_runs: когда обновлялись и когда следующий раз. */
export async function sourceStates(): Promise<SourceState[]> {
  const { rows } = await db().query<{ source: string; finished_at: Date; ok: boolean }>(
    `SELECT DISTINCT ON (source) source, finished_at, ok
     FROM sync_runs WHERE finished_at IS NOT NULL
     ORDER BY source, finished_at DESC`,
  );
  const last = new Map(rows.map((r) => [r.source, { at: r.finished_at, ok: r.ok }]));
  return ADAPTERS.map((adapter) => {
    const intervalMin = intervalFor(adapter);
    const l = last.get(adapter.source) ?? null;
    const waitMin = !l ? 0 : l.ok ? intervalMin : Math.min(intervalMin, RETRY_AFTER_FAIL_MIN);
    return { adapter, intervalMin, last: l, dueAt: new Date((l?.at.getTime() ?? 0) + waitMin * 60_000) };
  });
}
