import { TEAMS } from "@/lib/catalog";
import type { SportId, Team } from "@/lib/types";
import { hasDatabase } from "./db";
import { mockAllowed } from "./events-service";
import { ADAPTERS } from "./sync";
import { searchTeams } from "./teams-repo";

/**
 * Каталог команд для онбординга. Дисциплины с адаптером — из БД (реальные команды источников),
 * остальные — из мок-каталога, чтобы они совпадали с мок-событиями. На сервере мока нет (mockAllowed):
 * если база недоступна — ошибка.
 */
export async function findTeams(sports: SportId[], q: string, limitPerSport: number, league = "", lang: "ru" | "en" = "ru"): Promise<Team[]> {
  const query = q.trim().toLowerCase();
  const mock = mockAllowed();
  const fromMock = (list: SportId[]) =>
    mock ? TEAMS.filter((t) => list.includes(t.sport) && (!query || t.name.toLowerCase().includes(query))) : [];

  if (mock && !hasDatabase()) return fromMock(sports);
  const live = new Set<SportId>(ADAPTERS.flatMap((a) => a.sports));
  const dbSports = sports.filter((s) => live.has(s));
  const mockSports = sports.filter((s) => !live.has(s));
  try {
    const fromDb = dbSports.length ? await searchTeams(dbSports, query, limitPerSport, league, lang) : [];
    return [...fromDb, ...fromMock(mockSports)];
  } catch (err) {
    console.error(`[teams] БД недоступна${mock ? ", отдаю мок" : ""}:`, err instanceof Error ? err.message || err.name : err);
    if (!mock) throw err;
    return fromMock(sports);
  }
}
