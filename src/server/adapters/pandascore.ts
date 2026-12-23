import type { ScoreResult } from "@/lib/types";
import type { SportId } from "@/lib/types";
import { TBD, TBD_EN, esportsStage, esportsStageEn, esportsTournament, esportsTournamentEn } from "./esports-names";
import { DAYS_AHEAD, fetchJson, sleep, type Adapter, type NormalizedEvent, type NormalizedTeam } from "./types";

/**
 * Адаптер PandaScore (бесплатный план Fixtures: 1000 запросов/ч). Ключ — PANDASCORE_TOKEN, только на сервере.
 *
 * Что берём: матчи топ-турниров (tier из ESPORTS_TIERS, по умолчанию s,a,b)
 * и любые матчи «топ-команд» — тех, кто играл в таких турнирах за последний месяц.
 * Так в межсезонье видны матчи Spirit/NAVI и т. п. в турнирах уровнем ниже, но нет сотен мелких лиг.
 */

const BASE = "https://api.pandascore.co";

const GAMES: { slug: string; sport: SportId; label: string }[] = [
  { slug: "csgo", sport: "cs2", label: "CS2" },
  { slug: "dota2", sport: "dota2", label: "Dota 2" },
];

const UPCOMING_PAGES = 3;
const PAST_PAGES = 10;
/** Сколько дней прошлого смотреть, чтобы понять, кто сейчас «топ-команда» */
const TOP_WINDOW_DAYS = 30;
/** Окно событий: от −3 дней до DAYS_AHEAD */
const DAYS_BACK = 3;
/** Отменённые и перенесённые — только близкие: их не больше страницы, и дальние вытеснили бы нужные */
const OFF_DAYS_AHEAD = 21;

interface PsTeam {
  id: number;
  name: string;
  acronym: string | null;
  slug?: string | null;
  image_url: string | null;
  location: string | null;
}

interface PsMatch {
  id: number;
  name: string;
  status: "not_started" | "running" | "finished" | "postponed" | "canceled";
  begin_at: string | null;
  scheduled_at: string | null;
  number_of_games: number | null;
  match_type: string | null;
  opponents: { opponent: PsTeam; type: string }[];
  league: { id: number; name: string } | null;
  serie: { full_name: string | null; name: string | null } | null;
  tournament: { name: string; tier: string | null } | null;
  results?: { team_id: number; score: number }[];
  winner_id?: number | null;
}

/** Итоговый счёт по картам в порядке участников — только у завершённого матча
 *  (обновляемся раз в час, текущий счёт был бы устаревшим) */
function resultOf(m: PsMatch, opps: PsTeam[]): ScoreResult | undefined {
  if (m.status !== "finished" || opps.length !== 2 || !m.results?.length) return undefined;
  const score = (id: number) => m.results!.find((r) => r.team_id === id)?.score ?? 0;
  const scores: [number, number] = [score(opps[0].id), score(opps[1].id)];
  return { kind: "score", scores, winner: m.winner_id ? teamId(m.winner_id) : "draw" };
}

function tiers(): Set<string> {
  return new Set((process.env.ESPORTS_TIERS ?? "s,a,b").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean));
}

const teamId = (id: number) => `ps-${id}`;
const shortOf = (t: PsTeam) => (t.acronym || t.name).replace(/\s+/g, "").slice(0, 4).toUpperCase();

function bestOf(m: PsMatch): string | undefined {
  if (!m.number_of_games) return undefined;
  return m.match_type === "best_of" || !m.match_type ? `bo${m.number_of_games}` : undefined;
}

function statusOf(s: PsMatch["status"]): NormalizedEvent["status"] {
  if (s === "postponed") return "postponed";
  if (s === "canceled") return "cancelled";
  return undefined;
}

export const pandaScore: Adapter = {
  source: "PandaScore",
  key: "esports",
  // Сетки турниров заполняются по ходу дня, матчи часто сдвигаются; лимит 1000 запросов в час, проход — около 30
  intervalMin: 60,
  sports: GAMES.map((g) => g.sport),
  async fetch() {
    const token = process.env.PANDASCORE_TOKEN;
    if (!token) throw new Error("PANDASCORE_TOKEN не задан");
    const headers = { Authorization: `Bearer ${token}` };
    const allowed = tiers();
    const now = Date.now();
    const events: NormalizedEvent[] = [];
    const teams = new Map<number, NormalizedTeam>();

    const page = async (path: string) => {
      const list = await fetchJson<PsMatch[]>(`${BASE}${path}`, { headers });
      await sleep(250);
      return list;
    };

    for (const game of GAMES) {
      const isTop = (m: PsMatch) => allowed.has(m.tournament?.tier ?? "");

      // 1. Прошедшие матчи за TOP_WINDOW_DAYS → топ-команды с «весом» по числу матчей.
      // Важно: range по begin_at, иначе сортировка ставит матчи без даты первыми.
      const range = `range[begin_at]=${new Date(now - TOP_WINDOW_DAYS * 86400_000).toISOString()},${new Date(now).toISOString()}`;
      const past: PsMatch[] = [];
      for (let p = 1; p <= PAST_PAGES; p++) {
        const list = await page(`/${game.slug}/matches/past?per_page=100&page=${p}&sort=-begin_at&${range}`);
        past.push(...list);
        if (list.length < 100) break;
      }
      const upcoming: PsMatch[] = [];
      for (let p = 1; p <= UPCOMING_PAGES; p++) {
        const list = await page(`/${game.slug}/matches/upcoming?per_page=100&page=${p}&sort=begin_at`);
        upcoming.push(...list);
        if (list.length < 100) break;
      }
      const running = await page(`/${game.slug}/matches/running?per_page=100`);
      // Отменённые и перенесённые: у них нет begin_at, поэтому в запросы выше они не попадают,
      // и матч, отменённый после начала, оставался бы в расписании как обычный
      const offRange = `range[scheduled_at]=${new Date(now - DAYS_BACK * 86400_000).toISOString()},${new Date(now + OFF_DAYS_AHEAD * 86400_000).toISOString()}`;
      const off = await page(`/${game.slug}/matches?filter[status]=canceled,postponed&per_page=100&sort=-scheduled_at&${offRange}`);

      const topIds = new Set<number>();
      const addTeams = (m: PsMatch) => {
        for (const { opponent: o, type } of m.opponents) {
          if (type !== "Team") continue;
          topIds.add(o.id);
          const prev = teams.get(o.id);
          teams.set(o.id, {
            id: teamId(o.id),
            externalId: String(o.id),
            sport: game.sport,
            name: o.name,
            aliases: [o.acronym, o.slug].filter(Boolean).join(" "),
            short: shortOf(o),
            league: prev?.league ?? m.league?.name ?? game.label,
            logoUrl: o.image_url ?? undefined,
            country: o.location ?? undefined,
            weight: (prev?.weight ?? 0) + 1,
          });
        }
      };
      for (const m of [...past, ...upcoming, ...running]) if (isTop(m)) addTeams(m);

      // 2. События: топ-турнир или участвует топ-команда; без «зависших» матчей из прошлого
      const seen = new Set<number>();
      for (const m of [...running, ...upcoming, ...past, ...off]) {
        if (seen.has(m.id)) continue;
        seen.add(m.id);
        const begin = m.begin_at ?? m.scheduled_at;
        if (!begin) continue;
        const t = new Date(begin).getTime();
        if (t > now + DAYS_AHEAD * 86400_000 || t < now - DAYS_BACK * 86400_000) continue;
        if (m.status === "not_started" && t < now - 12 * 3600_000) continue; // источник забыл обновить
        const opps = m.opponents.filter((o) => o.type === "Team").map((o) => o.opponent);
        if (!isTop(m) && !opps.some((o) => topIds.has(o.id))) continue;

        const names = opps.map((o) => o.name);
        const namesEn = [...names];
        while (names.length < 2) names.push(TBD);
        while (namesEn.length < 2) namesEn.push(TBD_EN);
        const serie = m.serie?.full_name || m.serie?.name || undefined;
        events.push({
          id: `ps-${m.id}`,
          externalId: String(m.id),
          sport: game.sport,
          title: `${names[0]} — ${names[1]}`,
          tournament: esportsTournament(m.league?.name, serie) || game.label,
          stage: esportsStage(m.tournament?.name, m.name, bestOf(m)),
          participants: opps.map((o) => ({ id: teamId(o.id), name: o.name, short: shortOf(o), ...(o.image_url ? { logo: o.image_url } : {}) })),
          startsAt: new Date(begin).toISOString(),
          durationMin: Math.max(1, m.number_of_games ?? 1) * 55,
          status: statusOf(m.status),
          result: resultOf(m, opps),
          source: "PandaScore",
          venue: { city: "", tz: "UTC" }, // онлайн или площадка неизвестна — «местное время» не показываем
          // Названия команд и так латиницей — переводим только подписи турнира и этапа
          en: {
            title: `${namesEn[0]} — ${namesEn[1]}`,
            tournament: esportsTournamentEn(m.league?.name, serie) || game.label,
            stage: esportsStageEn(m.tournament?.name, m.name, bestOf(m)),
          },
          raw: m,
        });
      }
    }

    return { events, teams: [...teams.values()] };
  },
};
