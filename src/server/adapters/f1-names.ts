/**
 * Справочник F1 для русского интерфейса.
 * Источники не отдают часовой пояс трассы (IANA), поэтому держим его здесь (для «времени на месте»).
 */

/** За сколько прошедших дней обновляем события и протоколы (раньше — уже лежат в базе) */
export const F1_DAYS_BACK = 7;

/** circuitId (как в Jolpica) → [часовой пояс IANA, город по-русски] */
export const CIRCUITS: Record<string, [tz: string, city: string]> = {
  albert_park: ["Australia/Melbourne", "Мельбурн"],
  shanghai: ["Asia/Shanghai", "Шанхай"],
  suzuka: ["Asia/Tokyo", "Судзука"],
  bahrain: ["Asia/Bahrain", "Сахир"],
  jeddah: ["Asia/Riyadh", "Джидда"],
  miami: ["America/New_York", "Майами"],
  imola: ["Europe/Rome", "Имола"],
  villeneuve: ["America/Toronto", "Монреаль"],
  monaco: ["Europe/Monaco", "Монте-Карло"],
  catalunya: ["Europe/Madrid", "Барселона"],
  madring: ["Europe/Madrid", "Мадрид"],
  red_bull_ring: ["Europe/Vienna", "Шпильберг"],
  silverstone: ["Europe/London", "Сильверстоун"],
  spa: ["Europe/Brussels", "Спа"],
  hungaroring: ["Europe/Budapest", "Будапешт"],
  zandvoort: ["Europe/Amsterdam", "Зандворт"],
  monza: ["Europe/Rome", "Монца"],
  baku: ["Asia/Baku", "Баку"],
  sepang: ["Asia/Kuala_Lumpur", "Сепанг"],
  marina_bay: ["Asia/Singapore", "Сингапур"],
  americas: ["America/Chicago", "Остин"],
  rodriguez: ["America/Mexico_City", "Мехико"],
  interlagos: ["America/Sao_Paulo", "Сан-Паулу"],
  vegas: ["America/Los_Angeles", "Лас-Вегас"],
  losail: ["Asia/Qatar", "Лусаил"],
  yas_marina: ["Asia/Dubai", "Абу-Даби"],
  portimao: ["Europe/Lisbon", "Портимао"],
  istanbul: ["Europe/Istanbul", "Стамбул"],
};

/** circuit_key OpenF1 → circuitId */
export const OPENF1_CIRCUITS: Record<number, string> = {
  2: "silverstone", 4: "hungaroring", 7: "spa", 9: "americas", 10: "albert_park", 12: "sepang", 14: "interlagos",
  15: "catalunya", 19: "red_bull_ring", 22: "monaco", 23: "villeneuve", 39: "monza", 46: "suzuka", 49: "shanghai",
  55: "zandvoort", 59: "istanbul", 61: "marina_bay", 63: "bahrain", 65: "rodriguez", 70: "yas_marina", 144: "baku",
  147: "portimao", 149: "jeddah", 150: "losail", 151: "miami", 152: "vegas", 153: "madring",
};

/**
 * Место этапа в id события: трасса, а не номер этапа. Номера сдвигаются, когда этап отменяют посреди сезона,
 * и напоминания перешли бы на чужую гонку. Вторая гонка на той же трассе — «bahrain_2», отменённый двойник — null.
 */
export function circuitSlots() {
  const used = new Map<string, number>();
  return (circuit: string, cancelled = false): string | null => {
    const n = (used.get(circuit) ?? 0) + 1;
    if (n > 1 && cancelled) return null;
    used.set(circuit, n);
    return n === 1 ? circuit : `${circuit}_${n}`;
  };
}

/** Первое слово(а) в «X Grand Prix» → [полное «Гран-при …», короткое имя] */
const GP: Record<string, [full: string, short: string]> = {
  Australian: ["Гран-при Австралии", "Австралия"],
  Chinese: ["Гран-при Китая", "Китай"],
  Japanese: ["Гран-при Японии", "Япония"],
  Bahrain: ["Гран-при Бахрейна", "Бахрейн"],
  "Saudi Arabian": ["Гран-при Саудовской Аравии", "Саудовская Аравия"],
  Miami: ["Гран-при Майами", "Майами"],
  "Emilia Romagna": ["Гран-при Эмилии-Романьи", "Имола"],
  Canadian: ["Гран-при Канады", "Канада"],
  Monaco: ["Гран-при Монако", "Монако"],
  Barcelona: ["Гран-при Барселоны", "Барселона"],
  Spanish: ["Гран-при Испании", "Испания"],
  Austrian: ["Гран-при Австрии", "Австрия"],
  British: ["Гран-при Великобритании", "Великобритания"],
  Belgian: ["Гран-при Бельгии", "Бельгия"],
  Hungarian: ["Гран-при Венгрии", "Венгрия"],
  Dutch: ["Гран-при Нидерландов", "Нидерланды"],
  Italian: ["Гран-при Италии", "Италия"],
  Azerbaijan: ["Гран-при Азербайджана", "Баку"],
  Singapore: ["Гран-при Сингапура", "Сингапур"],
  "United States": ["Гран-при США", "Остин"],
  Mexican: ["Гран-при Мексики", "Мехико"],
  "Mexico City": ["Гран-при Мехико", "Мехико"],
  Brazilian: ["Гран-при Бразилии", "Бразилия"],
  "São Paulo": ["Гран-при Сан-Паулу", "Сан-Паулу"],
  "Las Vegas": ["Гран-при Лас-Вегаса", "Лас-Вегас"],
  Qatar: ["Гран-при Катара", "Катар"],
  "Abu Dhabi": ["Гран-при Абу-Даби", "Абу-Даби"],
  Portuguese: ["Гран-при Португалии", "Португалия"],
  Turkish: ["Гран-при Турции", "Турция"],
};

/** «Bahrain Grand Prix in Malaysia» → «Гран-при Бахрейна в Малайзии». Неизвестное — как есть. */
export function gpNames(raceName: string, circuitCity?: string): { tournament: string; shortName: string } {
  const m = raceName.match(/^(.+?) Grand Prix(?: in (.+))?$/);
  const known = m && GP[m[1]];
  if (!known) return { tournament: raceName, shortName: m?.[1] ?? raceName };
  const where = m[2] ? ` (${circuitCity ?? m[2]})` : "";
  return { tournament: known[0] + where, shortName: m[2] && circuitCity ? circuitCity : known[1] };
}

/** «Bahrain Grand Prix» → короткое «Bahrain»; для «… in Malaysia» — город трассы */
export function gpNamesEn(raceName: string, locality: string): { tournament: string; shortName: string } {
  const m = raceName.match(/^(.+?) Grand Prix(?: in (.+))?$/);
  return { tournament: raceName, shortName: m ? (m[2] ? locality : m[1]) : raceName };
}

/** Сессии уик-энда в порядке проведения: ключ Jolpica → наш id, название (en — как в OpenF1), длительность, сегменты */
export const SESSIONS = [
  { key: "FirstPractice", id: "fp1", title: "Практика 1", en: "Practice 1", durationMin: 60 },
  { key: "SecondPractice", id: "fp2", title: "Практика 2", en: "Practice 2", durationMin: 60 },
  { key: "ThirdPractice", id: "fp3", title: "Практика 3", en: "Practice 3", durationMin: 60 },
  { key: "SprintQualifying", id: "sq", title: "Спринт-квалификация", en: "Sprint Qualifying", durationMin: 45, segments: ["SQ1", "SQ2", "SQ3"] },
  { key: "SprintShootout", id: "sq", title: "Спринт-квалификация", en: "Sprint Qualifying", durationMin: 45, segments: ["SQ1", "SQ2", "SQ3"] },
  { key: "Sprint", id: "sprint", title: "Спринт", en: "Sprint", durationMin: 60 },
  { key: "Qualifying", id: "quali", title: "Квалификация", en: "Qualifying", durationMin: 60, segments: ["Q1", "Q2", "Q3"] },
  { key: "Race", id: "race", title: "Гонка", en: "Race", durationMin: 120 },
] as const;
