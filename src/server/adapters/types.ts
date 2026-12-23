import type { SportEvent, SportId } from "@/lib/types";

/** На сколько дней вперёд берём матчи: календарь показывает текущий месяц и три следующих (не больше 123 дней) */
export const DAYS_AHEAD = 125;

/** Событие от адаптера: единая модель + id у источника и сырая запись для отладки. */
export interface NormalizedEvent extends SportEvent {
  externalId: string;
  raw?: unknown;
  /** Английские названия (основные поля — по-русски) */
  en?: EventEn;
}

/** Английский вариант события: только то, что отличается от русского */
export interface EventEn {
  title?: string;
  tournament?: string;
  shortName?: string;
  stage?: string;
  venueCity?: string;
  participants?: Record<string, { name: string; short?: string }>;
}

/** Команда для каталога (онбординг, профиль). id совпадает с participants[].id в событиях. */
export interface NormalizedTeam {
  id: string;
  externalId: string;
  sport: SportId;
  name: string;
  /** Другие написания для поиска: оригинальное название, аббревиатура */
  aliases?: string;
  short: string;
  league: string;
  /** Турниры, в которых играет команда (вкладки лиг в онбординге) */
  competitions?: string[];
  logoUrl?: string;
  country?: string;
  /** Для сортировки в каталоге: чем больше, тем выше */
  weight: number;
  /** Английские названия */
  en?: { name?: string; short?: string; league?: string };
}

export interface AdapterResult {
  events: NormalizedEvent[];
  teams?: NormalizedTeam[];
}

/** Адаптер внешнего источника: забирает данные и приводит их к единой модели. */
export interface Adapter {
  /** Название источника, оно же показывается в карточке события («Источник») */
  source: string;
  /** Короткий ключ для настроек: SYNC_<KEY>_MIN в .env.local переопределяет интервал */
  key: string;
  /** Какие дисциплины покрывает: для них мок больше не подмешивается */
  sports: SportId[];
  /** Как часто обновлять источник в планировщике (npm run worker), минут */
  intervalMin: number;
  fetch(): Promise<AdapterResult>;
  /** Запасной источник: работает, когда основной недоступен, и только дополняет базу (см. sync.ts) */
  backup?: Pick<Adapter, "source" | "fetch">;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const UA = "Aconite/0.1 (+https://github.com/opusitach/aconite)";

/** fetch JSON с нашим User-Agent, повтором при 429/5xx и таймаутом. */
export async function fetchJson<T>(url: string, init: RequestInit = {}, attempts = 3): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, {
        ...init,
        headers: { "user-agent": UA, accept: "application/json", ...init.headers },
        signal: AbortSignal.timeout(20_000),
      });
      if (res.ok) return (await res.json()) as T;
      if (res.status === 429 || res.status >= 500) {
        const retryAfter = Number(res.headers.get("retry-after"));
        const waitMs = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 2000 * 2 ** i;
        lastErr = new Error(`${res.status} ${res.statusText} — ${url}`);
        await new Promise((r) => setTimeout(r, Math.min(waitMs, 60_000)));
        continue;
      }
      throw new Error(`${res.status} ${res.statusText} — ${url}`);
    } catch (err) {
      lastErr = err;
      if (err instanceof Error && /^\d{3} /.test(err.message) && !/^(429|5\d\d) /.test(err.message)) throw err;
      await new Promise((r) => setTimeout(r, 2000 * 2 ** i));
    }
  }
  throw lastErr;
}
