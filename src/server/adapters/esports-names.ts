/**
 * Русские подписи для киберспорта (PandaScore отдаёт всё по-английски).
 * Правила простые и предсказуемые; неизвестное оставляем как есть.
 */

const REGIONS: Record<string, string> = {
  Europe: "Европа",
  "Asia-Pacific": "Азия и Океания",
  Asia: "Азия",
  "South America": "Южная Америка",
  "North America": "Северная Америка",
  Americas: "Америка",
  China: "Китай",
  CIS: "СНГ",
  MENA: "Ближний Восток",
  Oceania: "Океания",
  "Western Europe": "Западная Европа",
  "Eastern Europe": "Восточная Европа",
  SEA: "Юго-Восточная Азия",
  Brazil: "Бразилия",
};

const REGION_RE = Object.keys(REGIONS)
  .sort((a, b) => b.length - a.length)
  .map((r) => r.replace(/[-]/g, "\\-"))
  .join("|");

/** Замены в названии серии/этапа: порядок важен (длинные фразы раньше коротких). */
const RULES: [RegExp, string | ((...m: string[]) => string)][] = [
  [new RegExp(`\\b(${REGION_RE}) Finals?\\b`, "g"), (_, r) => `финал, ${REGIONS[r]}`],
  [new RegExp(`\\b(${REGION_RE}) Qualifier\\b`, "g"), (_, r) => `квалификация, ${REGIONS[r]}`],
  [/\b(3rd|Third) place( decider| match| final)?\b/gi, "матч за 3-е место"],
  [/\bGrand Finals?\b/gi, "гранд-финал"],
  [
    /\b(Upper|Lower) Bracket (Semi-?finals?|Quarter-?finals?|Finals?|Round \d+)\b/gi,
    (_, side, what) => {
      const w = /semi/i.test(what) ? "полуфинал" : /quarter/i.test(what) ? "четвертьфинал" : /round/i.test(what) ? what.replace(/round/i, "раунд") : "финал";
      return `${w} ${/upper/i.test(side) ? "верхней" : "нижней"} сетки`;
    },
  ],
  [/\bUpper Bracket\b/gi, "верхняя сетка"],
  [/\bLower Bracket\b/gi, "нижняя сетка"],
  [/\bClosed Qualifiers?\b/gi, "закрытая квалификация"],
  [/\bOpen Qualifiers?\b/gi, "открытая квалификация"],
  [/\bLast Chance Qualifier\b/gi, "последний шанс"],
  [/\bQualifiers?\b/gi, "квалификация"],
  [/\bGroup Stage\b/gi, "групповой этап"],
  [/\bSwiss Stage\b/gi, "швейцарская система"],
  [/\bMain Event\b/gi, "основной этап"],
  [/\bRegular Season\b/gi, "регулярный сезон"],
  [/\bPlay-?offs?\b/gi, "плей-офф"],
  [/\bPlay-?In\b/gi, "плей-ин"],
  [/\bSemi-?finals?\b/gi, "полуфинал"],
  [/\bQuarter-?finals?\b/gi, "четвертьфинал"],
  [/\bFinals?\b/gi, "финал"],
  [/\bGroup ([A-Z0-9]+)\b/g, "группа $1"],
  [/\bStage (\d+)\b/gi, "этап $1"],
  [/\bSeason (\d+)\b/gi, "сезон $1"],
  [/\bSeries #?(\d+)\b/gi, "серия $1"],
  [/\bWeek (\d+)\b/gi, "неделя $1"],
  [/\bDay (\d+)\b/gi, "день $1"],
  [/\bRound (\d+)\b/gi, "раунд $1"],
];

function translate(text: string): string {
  let s = text;
  for (const [re, to] of RULES) s = s.replace(re, to as string);
  return s;
}

const tidy = (s: string) =>
  s
    .replace(/\b20\d\d\b/g, "")
    .replace(/\bseason\b/g, "Season") // год в названии серии почти всегда лишний: всё и так в 2026
    .replace(/([^\s,])\s+(сезон|серия) (\d+)/g, "$1, $2 $3") // «финал, Европа, сезон 52»
    .replace(/\s*,\s*,/g, ",")
    .replace(/\s{2,}/g, " ")
    .replace(/^[\s,·-]+|[\s,·-]+$/g, "")
    .trim();

/**
 * «League» + «Serie full_name» → «PGL Major Singapore», «CIS Battle, сезон 5», «ESL Challenger League, финал, Европа, сезон 52».
 * Географическое имя (Singapore) приклеиваем без запятой, переведённую часть — через запятую.
 */
export function esportsTournament(league: string | undefined, serie: string | undefined): string {
  const l = tidy(league ?? "");
  const rest = tidy(translate(tidy(serie ?? "")));
  if (!rest || rest.toLowerCase() === l.toLowerCase()) return l;
  if (!l) return rest;
  return /^[а-яё]/.test(rest) ? `${l}, ${rest}` : `${l} ${rest}`;
}

/** Раунд из имени матча («Quarterfinal 3: A vs B» → «четвертьфинал»), если он информативнее этапа турнира. */
export function roundFromMatchName(name: string | undefined): string | undefined {
  const prefix = name?.split(":")[0]?.trim();
  if (!prefix || !name?.includes(":")) return undefined;
  if (!/final|bracket|semi|quarter|decider|tiebreak|place/i.test(prefix)) return undefined;
  const r = translate(prefix.replace(/\s+\d+$/, "").replace(/\s+match$/i, ""))
    .replace(/\bDecider\b/i, "решающий матч")
    .replace(/\bTiebreakers?\b/i, "тай-брейк");
  return tidy(r).toLowerCase();
}

/** Этап («Group A», «Playoffs») + раунд + формат → «плей-офф, полуфинал, bo3» */
export function esportsStage(tournamentName: string | undefined, matchName: string | undefined, bo?: string): string | undefined {
  const stage = tournamentName ? tidy(translate(tournamentName)) : "";
  const round = roundFromMatchName(matchName);
  const parts = [stage, round && round !== stage ? round : "", bo].filter(Boolean);
  return parts.length ? parts.join(", ") : undefined;
}

/** Соперник ещё не известен */
export const TBD = "соперник уточняется";

// ── Английские подписи: исходные названия PandaScore, только без года и лишних пробелов ──

const tidyEn = (s: string) =>
  s
    .replace(/\b20\d\d\b/g, "")
    .replace(/\s{2,}/g, " ")
    .replace(/^[\s,·-]+|[\s,·-]+$/g, "")
    .trim();

/** «CCT Europe» + «Series #16 2026» → «CCT Europe Series #16» */
export function esportsTournamentEn(league: string | undefined, serie: string | undefined): string {
  const l = tidyEn(league ?? "");
  const rest = tidyEn(serie ?? "");
  if (!rest || rest.toLowerCase() === l.toLowerCase()) return l;
  return l ? `${l} ${rest}` : rest;
}

/** «Playoffs» + «Upper bracket semifinal 1: A vs B» + «bo3» → «Playoffs, upper bracket semifinal, bo3» */
export function esportsStageEn(tournamentName: string | undefined, matchName: string | undefined, bo?: string): string | undefined {
  const stage = tidyEn(tournamentName ?? "");
  const prefix = matchName?.includes(":") ? matchName.split(":")[0].trim() : "";
  const round =
    prefix && /final|bracket|semi|quarter|decider|tiebreak|place/i.test(prefix)
      ? prefix.replace(/\s+\d+$/, "").replace(/\s+match$/i, "").toLowerCase()
      : "";
  const parts = [stage, round && round !== stage.toLowerCase() ? round : "", bo].filter(Boolean);
  return parts.length ? parts.join(", ") : undefined;
}

export const TBD_EN = "TBD";
