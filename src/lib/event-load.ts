import type { Lang } from "./i18n";
import type { SportEvent } from "./types";

/** Событие вне загруженного расписания: дальний матч из календаря или старый результат. Помним недолго — время и счёт меняются */
const KEEP_MS = 60_000;

interface Load {
  at: number;
  promise: Promise<SportEvent | null>;
  /** Уже пришло. null — такого события нет */
  event?: SportEvent | null;
}
const loads = new Map<string, Load>();

/** Повторный вызов отдаёт ту же загрузку: её начинает касание карточки, а забирает страница события */
export function loadEvent(id: string, lang: Lang): Load {
  const key = `${lang}:${id}`;
  const known = loads.get(key);
  if (known && Date.now() - known.at < KEEP_MS) return known;
  const load: Load = {
    at: Date.now(),
    promise: fetch(`/api/events/${encodeURIComponent(id)}?lang=${lang}`)
      .then((r) => (r.ok || r.status === 404 ? r.json() : Promise.reject(new Error(`event: ${r.status}`))))
      .then((d: { event: SportEvent | null }) => (load.event = d.event)),
  };
  loads.set(key, load);
  // Не загрузилось — следующая попытка начнёт заново
  load.promise.catch(() => loads.delete(key));
  return load;
}

/** Событие, если оно уже загружено */
export function loadedEvent(id: string, lang: Lang): SportEvent | undefined {
  const load = loads.get(`${lang}:${id}`);
  return load && Date.now() - load.at < KEEP_MS ? (load.event ?? undefined) : undefined;
}
