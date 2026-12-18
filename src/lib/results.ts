import { f1DriverByJolpica } from "./f1-grid";
import type { Lang, Messages } from "./i18n";
import type { SportEvent } from "./types";

/** «2:1», с пенальти — «1:1 (пен. 4:3)». Нет счёта — undefined */
export function scoreText(e: SportEvent, m: Messages): string | undefined {
  const r = e.result;
  // Только итог: незавершённый счёт (без победителя) мог остаться от старых версий
  if (r?.kind !== "score" || !r.winner) return undefined;
  const base = `${r.scores[0]}:${r.scores[1]}`;
  return r.penalties ? `${base} (${m.common.pens} ${r.penalties[0]}:${r.penalties[1]})` : base;
}

/** Фамилия пилота на языке интерфейса (из состава, иначе из источника) */
export function f1DriverName(driverId: string, fallback: string, lang: Lang, short = false): string {
  const name = f1DriverByJolpica(driverId, lang)?.name ?? fallback;
  return short ? name.split(" ").slice(-1)[0] : name;
}

/** Итог сессии F1 одной строкой: «победа — Ферстаппен» / «поул — Хаджар» */
export function f1Summary(e: SportEvent, m: Messages, lang: Lang): string | undefined {
  const r = e.result;
  if (r?.kind !== "f1" || !r.rows.length) return undefined;
  const first = r.rows.find((x) => x.pos === 1) ?? r.rows[0];
  const name = f1DriverName(first.driver, first.name, lang, true);
  return e.id.endsWith("-quali") ? m.common.pole(name) : m.common.winner(name);
}

const F1_STATUS_RU: Record<string, string> = {
  Retired: "сход",
  "Did not start": "не стартовал",
  "Did not finish": "сход",
  Disqualified: "дисквалификация",
  Withdrew: "снят",
  "Not classified": "не классифицирован",
  Lapped: "круг отставания",
};

/** Статус строки протокола на языке интерфейса: «+1 Lap» → «+1 круг» */
export function f1Status(status: string, lang: Lang): string {
  if (lang === "en") return status;
  const laps = status.match(/^\+(\d+) Laps?$/);
  if (laps) {
    const n = Number(laps[1]);
    return `+${n} ${n === 1 ? "круг" : n < 5 ? "круга" : "кругов"}`;
  }
  return F1_STATUS_RU[status] ?? status;
}
