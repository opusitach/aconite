import { tzOffsetMinutes } from "./time";

/**
 * Все часовые пояса мира для выбора вручную.
 * Список берём из браузера (Intl, ~420 поясов IANA), названия городов — по-русски из словаря ниже,
 * для остальных — английское имя из идентификатора пояса. Регион («Центральная Европа», «Казахстан»)
 * даёт сам браузер на русском.
 */

/** Русские названия городов (идентификатор IANA → город). Остальные показываются латиницей. */
const CITY_RU: Record<string, string> = {
  UTC: "UTC",
  // Россия
  "Europe/Kaliningrad": "Калининград",
  "Europe/Moscow": "Москва",
  "Europe/Simferopol": "Симферополь",
  "Europe/Kirov": "Киров",
  "Europe/Volgograd": "Волгоград",
  "Europe/Astrakhan": "Астрахань",
  "Europe/Saratov": "Саратов",
  "Europe/Ulyanovsk": "Ульяновск",
  "Europe/Samara": "Самара",
  "Asia/Yekaterinburg": "Екатеринбург",
  "Asia/Omsk": "Омск",
  "Asia/Novosibirsk": "Новосибирск",
  "Asia/Barnaul": "Барнаул",
  "Asia/Tomsk": "Томск",
  "Asia/Novokuznetsk": "Новокузнецк",
  "Asia/Krasnoyarsk": "Красноярск",
  "Asia/Irkutsk": "Иркутск",
  "Asia/Chita": "Чита",
  "Asia/Yakutsk": "Якутск",
  "Asia/Khandyga": "Хандыга",
  "Asia/Vladivostok": "Владивосток",
  "Asia/Ust-Nera": "Усть-Нера",
  "Asia/Magadan": "Магадан",
  "Asia/Sakhalin": "Южно-Сахалинск",
  "Asia/Srednekolymsk": "Среднеколымск",
  "Asia/Kamchatka": "Петропавловск-Камчатский",
  "Asia/Anadyr": "Анадырь",
  // СНГ и соседи
  "Europe/Minsk": "Минск",
  "Europe/Kyiv": "Киев",
  "Europe/Kiev": "Киев",
  "Europe/Chisinau": "Кишинёв",
  "Asia/Tbilisi": "Тбилиси",
  "Asia/Yerevan": "Ереван",
  "Asia/Baku": "Баку",
  "Asia/Almaty": "Алматы",
  "Asia/Qostanay": "Костанай",
  "Asia/Aqtobe": "Актобе",
  "Asia/Aqtau": "Актау",
  "Asia/Atyrau": "Атырау",
  "Asia/Oral": "Уральск",
  "Asia/Qyzylorda": "Кызылорда",
  "Asia/Tashkent": "Ташкент",
  "Asia/Samarkand": "Самарканд",
  "Asia/Bishkek": "Бишкек",
  "Asia/Dushanbe": "Душанбе",
  "Asia/Ashgabat": "Ашхабад",
  "Asia/Ulaanbaatar": "Улан-Батор",
  // Европа
  "Europe/London": "Лондон",
  "Europe/Dublin": "Дублин",
  "Europe/Lisbon": "Лиссабон",
  "Atlantic/Canary": "Канарские острова",
  "Atlantic/Reykjavik": "Рейкьявик",
  "Europe/Paris": "Париж",
  "Europe/Berlin": "Берлин",
  "Europe/Madrid": "Мадрид",
  "Europe/Rome": "Рим",
  "Europe/Amsterdam": "Амстердам",
  "Europe/Brussels": "Брюссель",
  "Europe/Luxembourg": "Люксембург",
  "Europe/Monaco": "Монако",
  "Europe/Zurich": "Цюрих",
  "Europe/Vienna": "Вена",
  "Europe/Prague": "Прага",
  "Europe/Bratislava": "Братислава",
  "Europe/Budapest": "Будапешт",
  "Europe/Warsaw": "Варшава",
  "Europe/Copenhagen": "Копенгаген",
  "Europe/Oslo": "Осло",
  "Europe/Stockholm": "Стокгольм",
  "Europe/Helsinki": "Хельсинки",
  "Europe/Tallinn": "Таллин",
  "Europe/Riga": "Рига",
  "Europe/Vilnius": "Вильнюс",
  "Europe/Belgrade": "Белград",
  "Europe/Zagreb": "Загреб",
  "Europe/Ljubljana": "Любляна",
  "Europe/Sarajevo": "Сараево",
  "Europe/Podgorica": "Подгорица",
  "Europe/Skopje": "Скопье",
  "Europe/Tirane": "Тирана",
  "Europe/Sofia": "София",
  "Europe/Bucharest": "Бухарест",
  "Europe/Athens": "Афины",
  "Asia/Nicosia": "Никосия",
  "Europe/Istanbul": "Стамбул",
  "Europe/Malta": "Мальта",
  "Europe/Andorra": "Андорра",
  "Europe/Gibraltar": "Гибралтар",
  // Ближний Восток
  "Asia/Dubai": "Дубай",
  "Asia/Qatar": "Доха",
  "Asia/Bahrain": "Бахрейн",
  "Asia/Riyadh": "Эр-Рияд",
  "Asia/Kuwait": "Кувейт",
  "Asia/Muscat": "Маскат",
  "Asia/Baghdad": "Багдад",
  "Asia/Tehran": "Тегеран",
  "Asia/Jerusalem": "Иерусалим",
  "Asia/Tel_Aviv": "Тель-Авив",
  "Asia/Amman": "Амман",
  "Asia/Beirut": "Бейрут",
  "Asia/Damascus": "Дамаск",
  // Азия
  "Asia/Kabul": "Кабул",
  "Asia/Karachi": "Карачи",
  "Asia/Kolkata": "Индия (Калькутта)",
  "Asia/Calcutta": "Индия (Калькутта)", // старое имя, Chrome отдаёт его
  "Asia/Katmandu": "Катманду",
  "Asia/Rangoon": "Янгон",
  "Asia/Saigon": "Хошимин",
  "Asia/Kathmandu": "Катманду",
  "Asia/Colombo": "Коломбо",
  "Asia/Dhaka": "Дакка",
  "Asia/Yangon": "Янгон",
  "Asia/Bangkok": "Бангкок",
  "Asia/Ho_Chi_Minh": "Хошимин",
  "Asia/Jakarta": "Джакарта",
  "Asia/Kuala_Lumpur": "Куала-Лумпур",
  "Asia/Singapore": "Сингапур",
  "Asia/Manila": "Манила",
  "Asia/Shanghai": "Пекин, Шанхай",
  "Asia/Hong_Kong": "Гонконг",
  "Asia/Macau": "Макао",
  "Asia/Taipei": "Тайбэй",
  "Asia/Seoul": "Сеул",
  "Asia/Pyongyang": "Пхеньян",
  "Asia/Tokyo": "Токио",
  "Asia/Phnom_Penh": "Пномпень",
  "Asia/Vientiane": "Вьентьян",
  "Asia/Thimphu": "Тхимпху",
  "Indian/Maldives": "Мальдивы",
  "Indian/Mauritius": "Маврикий",
  "Indian/Mahe": "Сейшелы",
  // Африка
  "Africa/Cairo": "Каир",
  "Africa/Casablanca": "Касабланка",
  "Africa/Algiers": "Алжир",
  "Africa/Tunis": "Тунис",
  "Africa/Tripoli": "Триполи",
  "Africa/Lagos": "Лагос",
  "Africa/Accra": "Аккра",
  "Africa/Dakar": "Дакар",
  "Africa/Abidjan": "Абиджан",
  "Africa/Nairobi": "Найроби",
  "Africa/Addis_Ababa": "Аддис-Абеба",
  "Africa/Johannesburg": "Йоханнесбург",
  "Africa/Kinshasa": "Киншаса",
  "Africa/Luanda": "Луанда",
  "Africa/Khartoum": "Хартум",
  "Africa/Dar_es_Salaam": "Дар-эс-Салам",
  // Америка
  "America/New_York": "Нью-Йорк",
  "America/Toronto": "Торонто",
  "America/Montreal": "Монреаль",
  "America/Detroit": "Детройт",
  "America/Chicago": "Чикаго",
  "America/Mexico_City": "Мехико",
  "America/Denver": "Денвер",
  "America/Phoenix": "Финикс",
  "America/Los_Angeles": "Лос-Анджелес",
  "America/Vancouver": "Ванкувер",
  "America/Anchorage": "Анкоридж",
  "Pacific/Honolulu": "Гонолулу",
  "America/Halifax": "Галифакс",
  "America/St_Johns": "Сент-Джонс",
  "America/Havana": "Гавана",
  "America/Panama": "Панама",
  "America/Bogota": "Богота",
  "America/Lima": "Лима",
  "America/Caracas": "Каракас",
  "America/Santiago": "Сантьяго",
  "America/La_Paz": "Ла-Пас",
  "America/Asuncion": "Асунсьон",
  "America/Montevideo": "Монтевидео",
  "America/Argentina/Buenos_Aires": "Буэнос-Айрес",
  "America/Buenos_Aires": "Буэнос-Айрес",
  "America/Sao_Paulo": "Сан-Паулу",
  "America/Manaus": "Манаус",
  "America/Cancun": "Канкун",
  "America/Santo_Domingo": "Санто-Доминго",
  "America/Puerto_Rico": "Пуэрто-Рико",
  // Океания
  "Australia/Perth": "Перт",
  "Australia/Darwin": "Дарвин",
  "Australia/Adelaide": "Аделаида",
  "Australia/Brisbane": "Брисбен",
  "Australia/Sydney": "Сидней",
  "Australia/Melbourne": "Мельбурн",
  "Australia/Hobart": "Хобарт",
  "Pacific/Auckland": "Окленд",
  "Pacific/Fiji": "Фиджи",
  "Pacific/Guam": "Гуам",
  "Pacific/Tahiti": "Таити",
};

/** Поясов в списке, если браузер не умеет отдавать полный (старые webview) */
const ALIASES = new Set(["Europe/Kiev", "America/Buenos_Aires", "Asia/Tel_Aviv", "Asia/Calcutta", "Asia/Katmandu", "Asia/Rangoon", "Asia/Saigon"]);
const FALLBACK = Object.keys(CITY_RU).filter((tz) => !ALIASES.has(tz));

export interface TzEntry {
  tz: string;
  city: string;
  /** Регион по-русски от браузера: «Центральная Европа», «Казахстан» */
  region: string;
  /** Смещение от UTC сейчас, минуты */
  offset: number;
}

/** Английское имя, если оно отличается от идентификатора */
const CITY_EN: Record<string, string> = {
  "Asia/Calcutta": "Kolkata",
  "Asia/Kolkata": "Kolkata",
  "Asia/Saigon": "Ho Chi Minh City",
  "Asia/Ho_Chi_Minh": "Ho Chi Minh City",
  "Asia/Katmandu": "Kathmandu",
  "Asia/Rangoon": "Yangon",
  "Europe/Kiev": "Kyiv",
  "Asia/Shanghai": "Beijing, Shanghai",
};

/** Город по идентификатору: по-русски из словаря или латиницей («America/Argentina/Buenos_Aires» → «Buenos Aires») */
export function tzCity(tz: string, lang: "ru" | "en" = "ru"): string {
  if (lang === "ru" && CITY_RU[tz]) return CITY_RU[tz];
  return CITY_EN[tz] ?? tz.split("/").pop()!.replace(/_/g, " ");
}

function tzRegion(tz: string, date: Date, lang: "ru" | "en"): string {
  try {
    const name =
      new Intl.DateTimeFormat(lang, { timeZone: tz, timeZoneName: "longGeneric" })
        .formatToParts(date)
        .find((p) => p.type === "timeZoneName")?.value ?? "";
    return name
      .replace(/,?\s*стандартное время$/i, "")
      .replace(/\s*стандартное время$/i, "")
      .replace(/\s+Standard Time$/i, "")
      .replace(/\s+Time$/i, "")
      .trim();
  } catch {
    return "";
  }
}

const cache = new Map<string, TzEntry[]>();

/** Все пояса, отсортированные по смещению от UTC, внутри — по городу. Кэш на сутки (смещения меняются с летним временем). */
export function allTimezones(date = new Date(), lang: "ru" | "en" = "ru"): TzEntry[] {
  const cacheKey = `${date.toISOString().slice(0, 10)}:${lang}`;
  const cached = cache.get(cacheKey);
  if (cached) return cached;
  let ids: string[] = FALLBACK;
  try {
    const supported = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("timeZone");
    if (supported?.length) ids = supported.includes("UTC") ? supported : [...supported, "UTC"];
  } catch {}
  const list: TzEntry[] = [];
  for (const tz of ids) {
    try {
      list.push({ tz, city: tzCity(tz, lang), region: tzRegion(tz, date, lang), offset: tzOffsetMinutes(tz, date) });
    } catch {
      // пояс, который движок не знает
    }
  }
  list.sort((a, b) => a.offset - b.offset || a.city.localeCompare(b.city, "ru"));
  cache.clear();
  cache.set(cacheKey, list);
  return list;
}

/** «+3», «UTC+3», «+5:30», «-4» → смещение в минутах */
function parseOffset(q: string): number | undefined {
  const m = q.replace(/^(utc|gmt)\s*/i, "").match(/^([+-−])\s*(\d{1,2})(?::?(\d{2}))?$/);
  if (!m) return undefined;
  const sign = m[1] === "+" ? 1 : -1;
  return sign * (Number(m[2]) * 60 + Number(m[3] ?? 0));
}

/** Поиск по русскому и латинскому названию города, идентификатору, региону и смещению («+3», «UTC+5:30») */
export function searchTimezones(query: string, date = new Date(), lang: "ru" | "en" = "ru"): TzEntry[] {
  const q = query.trim().toLowerCase();
  const all = allTimezones(date, lang);
  // Русские названия ищем и в английском интерфейсе — люди пишут как привыкли
  const ruCity = (tz: string) => (lang === "en" ? tzCity(tz, "ru").toLowerCase() : "");
  if (!q) return all;
  const offset = parseOffset(q);
  if (offset !== undefined) return all.filter((t) => t.offset === offset);
  const starts: TzEntry[] = [];
  const contains: TzEntry[] = [];
  for (const t of all) {
    const latin = t.tz.split("/").pop()!.replace(/_/g, " ").toLowerCase();
    const city = t.city.toLowerCase();
    const ru = ruCity(t.tz);
    if (city.startsWith(q) || latin.startsWith(q) || (ru && ru.startsWith(q))) starts.push(t);
    else if (city.includes(q) || latin.includes(q) || t.tz.toLowerCase().includes(q) || t.region.toLowerCase().includes(q))
      contains.push(t);
  }
  return [...starts, ...contains];
}
