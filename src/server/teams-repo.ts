import type { SportId, Team } from "@/lib/types";
import type { NormalizedTeam } from "./adapters/types";
import { db } from "./db";

interface TeamRow {
  id: string;
  sport: SportId;
  name: string;
  short: string;
  league: string;
  logo_url: string | null;
  i18n: { en?: { name?: string; short?: string; league?: string } } | null;
}

type Lang = "ru" | "en";

const toTeam = (r: TeamRow, lang: Lang = "ru"): Team => {
  const en = lang === "en" ? r.i18n?.en : undefined;
  return {
    id: r.id,
    sport: r.sport,
    name: en?.name ?? r.name,
    short: en?.short ?? r.short,
    league: en?.league ?? r.league,
    ...(r.logo_url ? { logo: r.logo_url } : {}),
  };
};

/**
 * Поиск по каталогу: по дисциплинам и подстроке имени (русского или английского).
 * league — вкладка лиги: только команды этого турнира, по алфавиту. На дисциплины без турниров
 * (киберспорт) не влияет. Без вкладки — самые «весомые» сверху.
 */
export async function searchTeams(sports: SportId[], q: string, limitPerSport: number, league = "", lang: Lang = "ru"): Promise<Team[]> {
  const { rows } = await db().query<TeamRow>(
    `SELECT id, sport, name, short, league, logo_url, i18n FROM (
       SELECT *, row_number() OVER (
         PARTITION BY sport
         ORDER BY CASE WHEN $4 <> '' AND cardinality(competitions) > 0 THEN 0 ELSE weight END DESC,
           CASE WHEN $5 = 'en' THEN coalesce(i18n->'en'->>'name', name) ELSE name END
       ) AS rn
       FROM teams
       WHERE sport = ANY($1) AND ($2 = '' OR lower(name) LIKE '%' || lower($2) || '%'
         OR lower(aliases) LIKE '%' || lower($2) || '%' OR lower(short) = lower($2))
         AND ($4 = '' OR cardinality(competitions) = 0 OR $4 = ANY(competitions))
     ) t WHERE rn <= $3
     ORDER BY sport, rn`,
    [sports, q, limitPerSport, league, lang],
  );
  return rows.map((r) => toTeam(r, lang));
}

export async function getTeams(ids: string[], lang: Lang = "ru"): Promise<Team[]> {
  if (!ids.length) return [];
  const { rows } = await db().query<TeamRow>(
    "SELECT id, sport, name, short, league, logo_url, i18n FROM teams WHERE id = ANY($1)",
    [ids],
  );
  return rows.map((r) => toTeam(r, lang));
}

export async function upsertTeams(source: string, teams: NormalizedTeam[]): Promise<number> {
  if (!teams.length) return 0;
  const client = await db().connect();
  try {
    await client.query("BEGIN");
    for (const t of teams) {
      await client.query(
        `INSERT INTO teams (id, source, external_id, sport, name, short, league, logo_url, country, weight, aliases, competitions, i18n)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
         ON CONFLICT (source, external_id) DO UPDATE SET
           sport = EXCLUDED.sport, name = EXCLUDED.name, short = EXCLUDED.short, league = EXCLUDED.league,
           logo_url = EXCLUDED.logo_url, country = EXCLUDED.country, weight = EXCLUDED.weight,
           aliases = EXCLUDED.aliases, competitions = EXCLUDED.competitions, i18n = EXCLUDED.i18n, updated_at = now()`,
        [t.id, source, t.externalId, t.sport, t.name, t.short, t.league, t.logoUrl ?? null, t.country ?? null, t.weight, t.aliases ?? "", t.competitions ?? [], JSON.stringify(t.en ? { en: t.en } : {})],
      );
    }
    await client.query("COMMIT");
    return teams.length;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
