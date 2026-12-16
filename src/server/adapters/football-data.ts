import { CLUBS_RU, cleanClubName } from "./football-names";
import type { ScoreResult } from "@/lib/types";
import { fetchJson, sleep, type Adapter, type NormalizedEvent, type NormalizedTeam } from "./types";

/**
 * Адаптер football-data.org (бесплатный план: 10 запросов/мин, 12 турниров, расписание с задержкой).
 * Ключ — FOOTBALL_DATA_TOKEN. Берём топ-лиги Европы и Лигу чемпионов.
 */

const BASE = "https://api.football-data.org/v4";
/** Пауза между запросами: 10 запросов/мин → не чаще раза в 6 с, берём с запасом */
const GAP_MS = 6500;
/** Окно синхронизации матчей: от «вчера» до +21 дня */
const DAYS_BACK = 2;
const DAYS_AHEAD = 21;

/** Код турнира → [название, домашний часовой пояс или null для еврокубков] */
export const COMPETITIONS: Record<string, { name: string; en: string; tag: string; weight: number }> = {
  PL: { name: "АПЛ", en: "Premier League", tag: "АПЛ", weight: 60 },
  PD: { name: "Ла Лига", en: "LaLiga", tag: "ЛА ЛИГА", weight: 50 },
  BL1: { name: "Бундеслига", en: "Bundesliga", tag: "БУНДЕСЛИГА", weight: 40 },
  SA: { name: "Серия А", en: "Serie A", tag: "СЕРИЯ А", weight: 30 },
  FL1: { name: "Лига 1", en: "Ligue 1", tag: "ЛИГА 1", weight: 20 },
  CL: { name: "Лига чемпионов", en: "Champions League", tag: "ЛЧ", weight: 0 },
};

/** Страна (как её называет football-data.org) → часовой пояс IANA */
const COUNTRY_TZ: Record<string, string> = {
  England: "Europe/London", Scotland: "Europe/London", Wales: "Europe/London",
  Spain: "Europe/Madrid", Germany: "Europe/Berlin", Italy: "Europe/Rome", France: "Europe/Paris",
  Portugal: "Europe/Lisbon", Netherlands: "Europe/Amsterdam", Belgium: "Europe/Brussels",
  Turkey: "Europe/Istanbul", "Czech Republic": "Europe/Prague", Ukraine: "Europe/Kyiv",
  Greece: "Europe/Athens", Austria: "Europe/Vienna", Norway: "Europe/Oslo", Slovakia: "Europe/Bratislava",
  Azerbaijan: "Asia/Baku", Switzerland: "Europe/Zurich", Denmark: "Europe/Copenhagen", Sweden: "Europe/Stockholm",
  Poland: "Europe/Warsaw", Croatia: "Europe/Zagreb", Serbia: "Europe/Belgrade", Hungary: "Europe/Budapest",
  Cyprus: "Asia/Nicosia", Kazakhstan: "Asia/Almaty", Israel: "Asia/Jerusalem", Romania: "Europe/Bucharest",
  Bulgaria: "Europe/Sofia", Slovenia: "Europe/Ljubljana", Russia: "Europe/Moscow",
};

const STAGES_EN: Record<string, string> = {
  LEAGUE_STAGE: "league phase",
  GROUP_STAGE: "group stage",
  PLAYOFFS: "knockout play-offs",
  LAST_16: "round of 16",
  QUARTER_FINALS: "quarter-finals",
  SEMI_FINALS: "semi-finals",
  FINAL: "final",
};

const STAGES: Record<string, string> = {
  LEAGUE_STAGE: "общий этап",
  GROUP_STAGE: "групповой этап",
  PLAYOFFS: "плей-офф",
  LAST_16: "1/8 финала",
  QUARTER_FINALS: "1/4 финала",
  SEMI_FINALS: "1/2 финала",
  FINAL: "финал",
};

interface FdTeam {
  id: number;
  name: string;
  shortName?: string;
  tla?: string;
  crest?: string;
  area?: { name: string };
  venue?: string;
}

interface FdMatch {
  id: number;
  utcDate: string;
  status: string;
  stage?: string;
  matchday?: number | null;
  homeTeam: { id: number | null; name: string | null; shortName?: string | null; tla?: string | null };
  awayTeam: { id: number | null; name: string | null; shortName?: string | null; tla?: string | null };
  score?: {
    winner: "HOME_TEAM" | "AWAY_TEAM" | "DRAW" | null;
    duration?: string;
    fullTime: { home: number | null; away: number | null };
    penalties?: { home: number | null; away: number | null };
  };
}

const LIVE = new Set(["IN_PLAY", "PAUSED", "LIVE"]);

/** Счёт: итоговый после матча, текущий — во время (если тариф его отдаёт). До начала — нет. */
function resultOf(m: FdMatch): ScoreResult | undefined {
  const ft = m.score?.fullTime;
  if (!ft || ft.home == null || ft.away == null) return undefined;
  if (m.status !== "FINISHED" && !LIVE.has(m.status)) return undefined;
  const pen = m.score?.penalties;
  const winner =
    m.status !== "FINISHED" ? undefined
    : m.score?.winner === "HOME_TEAM" ? teamId(m.homeTeam.id!)
    : m.score?.winner === "AWAY_TEAM" ? teamId(m.awayTeam.id!)
    : "draw";
  return {
    kind: "score",
    scores: [ft.home, ft.away],
    ...(winner ? { winner } : {}),
    ...(pen && pen.home != null && pen.away != null && m.score?.duration === "PENALTY_SHOOTOUT" ? { penalties: [pen.home, pen.away] as [number, number] } : {}),
  };
}

const teamId = (id: number) => `fb-${id}`;
const shortOf = (t: { tla?: string | null; shortName?: string | null; name?: string | null }) =>
  (t.tla || t.shortName || t.name || "?").slice(0, 4).toUpperCase();
const ymd = (d: Date) => d.toISOString().slice(0, 10);

/** Клубы без русского названия — чтобы дописать их в football-names.ts */
const unmapped = new Map<number, string>();

/** Русское название клуба или очищенное английское */
function clubName(id: number, t: { shortName?: string | null; name?: string | null }): string {
  const ru = CLUBS_RU[id];
  if (ru) return ru[0];
  const en = cleanClubName(t.shortName || t.name || "?");
  unmapped.set(id, t.name || en);
  return en;
}

function clubShort(id: number, t: { tla?: string | null; shortName?: string | null; name?: string | null }): string {
  return CLUBS_RU[id]?.[1] ?? shortOf(t);
}

function stageLabel(m: FdMatch, lang: "ru" | "en" = "ru"): string | undefined {
  const tour = m.matchday ? (lang === "en" ? `matchday ${m.matchday}` : `${m.matchday}-й тур`) : undefined;
  if (!m.stage || m.stage === "REGULAR_SEASON") return tour && lang === "en" ? `Matchday ${m.matchday}` : tour;
  const s = (lang === "en" ? STAGES_EN : STAGES)[m.stage] ?? m.stage.toLowerCase().replace(/_/g, " ");
  return m.stage === "LEAGUE_STAGE" && tour ? `${s}, ${tour}` : s;
}

/** Английское название клуба: короткое имя источника без «FC» и годов */
const clubEn = (t: { shortName?: string | null; name?: string | null }) => cleanClubName(t.shortName || t.name || "?");
const shortEn = (t: { tla?: string | null; shortName?: string | null; name?: string | null }) => shortOf(t);

function statusOf(s: string): NormalizedEvent["status"] {
  if (s === "POSTPONED" || s === "SUSPENDED") return "postponed";
  if (s === "CANCELLED") return "cancelled";
  return undefined; // остальное считаем по времени на клиенте
}

export const footballData: Adapter = {
  source: "football-data.org",
  key: "football",
  // Время матчей уточняется за 1–2 недели, переносы редки; один проход — 13 запросов из лимита 10 в минуту
  intervalMin: 180,
  sports: ["football"],
  async fetch() {
    const token = process.env.FOOTBALL_DATA_TOKEN;
    if (!token) throw new Error("FOOTBALL_DATA_TOKEN не задан");
    const headers = { "X-Auth-Token": token };
    const now = Date.now();
    const from = ymd(new Date(now - DAYS_BACK * 86400_000));
    const to = ymd(new Date(now + DAYS_AHEAD * 86400_000));

    const teams = new Map<number, NormalizedTeam & { venue?: string }>();
    const matches: { code: string; m: FdMatch }[] = [];
    let first = true;
    const call = async <T>(path: string) => {
      if (!first) await sleep(GAP_MS);
      first = false;
      return fetchJson<T>(`${BASE}${path}`, { headers });
    };

    for (const [code, comp] of Object.entries(COMPETITIONS)) {
      // Состав турнира — для каталога команд (лига, логотип, страна, стадион)
      const t = await call<{ teams: FdTeam[] }>(`/competitions/${code}/teams`);
      for (const x of t.teams) {
        const prev = teams.get(x.id);
        const competitions = [...new Set([...(prev?.competitions ?? []), comp.name])];
        // Внутренний чемпионат важнее еврокубка: подпись «АПЛ», а не «Лига чемпионов»
        if (prev && (code === "CL" || prev.weight >= comp.weight)) {
          prev.competitions = competitions;
          continue;
        }
        teams.set(x.id, {
          competitions,
          id: teamId(x.id),
          externalId: String(x.id),
          sport: "football",
          name: clubName(x.id, x),
          aliases: [x.name, x.shortName, x.tla].filter(Boolean).join(" "),
          short: clubShort(x.id, x),
          league: comp.name,
          en: { name: clubEn(x), short: shortEn(x), league: comp.en },
          logoUrl: x.crest,
          country: x.area?.name,
          weight: comp.weight,
          venue: x.venue,
        });
      }
      const res = await call<{ matches: FdMatch[] }>(`/competitions/${code}/matches?dateFrom=${from}&dateTo=${to}`);
      for (const m of res.matches) matches.push({ code, m });
    }

    const events: NormalizedEvent[] = [];
    for (const { code, m } of matches) {
      if (!m.homeTeam.id || !m.awayTeam.id) continue; // соперник ещё не определён
      const home = teams.get(m.homeTeam.id);
      const away = teams.get(m.awayTeam.id);
      const homeName = home?.name ?? clubName(m.homeTeam.id, m.homeTeam);
      const awayName = away?.name ?? clubName(m.awayTeam.id, m.awayTeam);
      const tz = (home?.country && COUNTRY_TZ[home.country]) || "UTC";
      const homeEn = home?.en?.name ?? clubEn(m.homeTeam);
      const awayEn = away?.en?.name ?? clubEn(m.awayTeam);
      events.push({
        id: `fb-${m.id}`,
        externalId: String(m.id),
        sport: "football",
        title: `${homeName} — ${awayName}`,
        tournament: COMPETITIONS[code].name,
        stage: stageLabel(m),
        participants: [
          { id: teamId(m.homeTeam.id), name: homeName, short: home?.short ?? clubShort(m.homeTeam.id, m.homeTeam) },
          { id: teamId(m.awayTeam.id), name: awayName, short: away?.short ?? clubShort(m.awayTeam.id, m.awayTeam) },
        ],
        startsAt: new Date(m.utcDate).toISOString(),
        durationMin: 110,
        status: statusOf(m.status),
        result: resultOf(m),
        source: "football-data.org",
        venue: { city: home?.venue ?? home?.country ?? "", tz },
        en: {
          title: `${homeEn} — ${awayEn}`,
          tournament: COMPETITIONS[code].en,
          stage: stageLabel(m, "en"),
          participants: {
            [teamId(m.homeTeam.id)]: { name: homeEn, short: home?.en?.short ?? shortEn(m.homeTeam) },
            [teamId(m.awayTeam.id)]: { name: awayEn, short: away?.en?.short ?? shortEn(m.awayTeam) },
          },
        },
        raw: m,
      });
    }

    if (unmapped.size) {
      console.warn(`[football-data] нет русских названий (${unmapped.size}), допиши в football-names.ts:`,
        [...unmapped].map(([id, n]) => `${id} ${n}`).join("; "));
      unmapped.clear();
    }
    return { events, teams: [...teams.values()].map(({ venue: _v, ...t }) => t) };
  },
};
