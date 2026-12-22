import type { Lang } from "./i18n";
import type { Profile, Team } from "./types";

/**
 * Состав Формулы 1, внесённый вручную по formula1.com (сезон 2026).
 * Сессии F1 общие для всего пелотона, поэтому пилоты и команды не участники событий:
 * выбор показывает F1 в расписании и отмечает «твоих» в карточке сессии.
 * Обновлять при смене состава (обычно к сезону): поменять пилотов в F1_DRIVERS.
 */

interface F1Team {
  id: string;
  ru: string;
  en: string;
  short: string;
  /** Цвет команды; text — цвет цифр поверх него */
  color: string;
  text: string;
  /** Папка команды в медиатеке formula1.com (логотип и фото пилотов) */
  media: string;
}

/** Официальный цветной логотип команды с formula1.com — на белом круге, как гербы клубов */
const teamLogoUrl = (media: string) =>
  `https://media.formula1.com/image/upload/c_fit,w_96,h_96/q_auto/v1740000001/common/f1/2026/${media}/2026${media}logo.webp`;

interface F1Driver {
  id: string;
  ru: string;
  en: string;
  number: number;
  team: string;
  /** Фото в медиатеке formula1.com: папка команды/код пилота */
  photo: string;
}

/** Официальное фото пилота, обрезанное по лицу (Cloudinary formula1.com, грузится по ссылке, как эмблемы клубов) */
const photoUrl = (photo: string) => {
  const [team, code] = photo.split("/");
  return `https://media.formula1.com/image/upload/c_thumb,g_face,z_0.7,w_120,h_120/q_auto/v1740000001/common/f1/2026/${team}/${code}/2026${team}${code}right.webp`;
};

export const F1_TEAMS: F1Team[] = [
  { id: "mclaren", ru: "Макларен", en: "McLaren", short: "MCL", color: "#FF8000", text: "#111", media: "mclaren" },
  { id: "mercedes", ru: "Мерседес", en: "Mercedes", short: "MER", color: "#27F4D2", text: "#111", media: "mercedes" },
  { id: "red_bull", ru: "Ред Булл", en: "Red Bull Racing", short: "RBR", color: "#3671C6", text: "#fff", media: "redbullracing" },
  { id: "ferrari", ru: "Феррари", en: "Ferrari", short: "FER", color: "#E8002D", text: "#fff", media: "ferrari" },
  { id: "williams", ru: "Уильямс", en: "Williams", short: "WIL", color: "#64C4FF", text: "#111", media: "williams" },
  { id: "rb", ru: "Рейсинг Буллз", en: "Racing Bulls", short: "RB", color: "#6692FF", text: "#fff", media: "racingbulls" },
  { id: "aston_martin", ru: "Астон Мартин", en: "Aston Martin", short: "AMR", color: "#229971", text: "#fff", media: "astonmartin" },
  { id: "haas", ru: "Хаас", en: "Haas F1 Team", short: "HAA", color: "#B6BABD", text: "#111", media: "haasf1team" },
  { id: "audi", ru: "Ауди", en: "Audi", short: "AUD", color: "#F50537", text: "#fff", media: "audi" },
  { id: "alpine", ru: "Альпин", en: "Alpine", short: "ALP", color: "#0093CC", text: "#fff", media: "alpine" },
  { id: "cadillac", ru: "Кадиллак", en: "Cadillac", short: "CAD", color: "#4D4D4D", text: "#fff", media: "cadillac" },
];

export const F1_DRIVERS: F1Driver[] = [
  { id: "norris", ru: "Ландо Норрис", en: "Lando Norris", number: 1, team: "mclaren", photo: "mclaren/lannor01" },
  { id: "piastri", ru: "Оскар Пиастри", en: "Oscar Piastri", number: 81, team: "mclaren", photo: "mclaren/oscpia01" },
  { id: "russell", ru: "Джордж Расселл", en: "George Russell", number: 63, team: "mercedes", photo: "mercedes/georus01" },
  { id: "antonelli", ru: "Кими Антонелли", en: "Kimi Antonelli", number: 12, team: "mercedes", photo: "mercedes/andant01" },
  { id: "verstappen", ru: "Макс Ферстаппен", en: "Max Verstappen", number: 3, team: "red_bull", photo: "redbullracing/maxver01" },
  { id: "hadjar", ru: "Исак Хаджар", en: "Isack Hadjar", number: 6, team: "red_bull", photo: "redbullracing/isahad01" },
  { id: "leclerc", ru: "Шарль Леклер", en: "Charles Leclerc", number: 16, team: "ferrari", photo: "ferrari/chalec01" },
  { id: "hamilton", ru: "Льюис Хэмилтон", en: "Lewis Hamilton", number: 44, team: "ferrari", photo: "ferrari/lewham01" },
  { id: "sainz", ru: "Карлос Сайнс", en: "Carlos Sainz", number: 55, team: "williams", photo: "williams/carsai01" },
  { id: "albon", ru: "Александер Албон", en: "Alexander Albon", number: 23, team: "williams", photo: "williams/alealb01" },
  { id: "lawson", ru: "Лиам Лоусон", en: "Liam Lawson", number: 30, team: "rb", photo: "racingbulls/lialaw01" },
  { id: "lindblad", ru: "Арвид Линдблад", en: "Arvid Lindblad", number: 41, team: "rb", photo: "racingbulls/arvlin01" },
  { id: "alonso", ru: "Фернандо Алонсо", en: "Fernando Alonso", number: 14, team: "aston_martin", photo: "astonmartin/feralo01" },
  { id: "stroll", ru: "Лэнс Стролл", en: "Lance Stroll", number: 18, team: "aston_martin", photo: "astonmartin/lanstr01" },
  { id: "bearman", ru: "Оливер Берман", en: "Oliver Bearman", number: 87, team: "haas", photo: "haasf1team/olibea01" },
  { id: "camara", ru: "Рафаэл Камара", en: "Rafael Camara", number: 51, team: "haas", photo: "haasf1team/rafcam01" },
  { id: "hulkenberg", ru: "Нико Хюлькенберг", en: "Nico Hülkenberg", number: 27, team: "audi", photo: "audi/nichul01" },
  { id: "bortoleto", ru: "Габриэл Бортолето", en: "Gabriel Bortoleto", number: 5, team: "audi", photo: "audi/gabbor01" },
  { id: "gasly", ru: "Пьер Гасли", en: "Pierre Gasly", number: 10, team: "alpine", photo: "alpine/piegas01" },
  { id: "colapinto", ru: "Франко Колапинто", en: "Franco Colapinto", number: 43, team: "alpine", photo: "alpine/fracol01" },
  { id: "perez", ru: "Серхио Перес", en: "Sergio Pérez", number: 11, team: "cadillac", photo: "cadillac/serper01" },
  { id: "bottas", ru: "Валттери Боттас", en: "Valtteri Bottas", number: 77, team: "cadillac", photo: "cadillac/valbot01" },
];

/** driverId в Jolpica, если он отличается от нашего id */
const JOLPICA_DRIVER: Record<string, string> = {
  max_verstappen: "verstappen",
  arvid_lindblad: "lindblad",
  rafael_camara: "camara",
};

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/ f1 team$/, "").trim();

/** Фамилия из OpenF1 («PEREZ») → наш id пилота; не из состава — фамилия как id */
export function f1DriverIdByLastName(last: string): string {
  return F1_DRIVERS.find((d) => plain(d.en.split(" ").pop()!) === plain(last))?.id ?? plain(last).replace(/[^a-z0-9]+/g, "_");
}

/** Название команды из OpenF1 → наш id; незнакомая — как есть, оно же попадёт на экран */
export function f1TeamIdByName(name: string): string {
  return F1_TEAMS.find((t) => plain(t.en) === plain(name))?.id ?? name;
}

/** Пилот из протокола → запись состава (имя на языке, фото, цвет команды) */
export function f1DriverByResult(driverId: string, lang: Lang): Team | undefined {
  return f1PickById(DRIVER_PREFIX + (JOLPICA_DRIVER[driverId] ?? driverId), lang);
}

/** Команда из протокола (id те же, что constructorId в Jolpica) */
export function f1TeamByResult(constructorId: string, lang: Lang): Team | undefined {
  return f1PickById(TEAM_PREFIX + constructorId, lang);
}

/** Выбран ли пилот или его команда в профиле — чтобы подсветить строку протокола */
export function isPickedRow(teams: string[], driverId: string, constructorId: string): boolean {
  return teams.includes(DRIVER_PREFIX + (JOLPICA_DRIVER[driverId] ?? driverId)) || teams.includes(TEAM_PREFIX + constructorId);
}

const TEAM_PREFIX = "f1t-";
const DRIVER_PREFIX = "f1d-";

export const isF1Pick = (id: string) => id.startsWith(TEAM_PREFIX) || id.startsWith(DRIVER_PREFIX);
export const isF1Driver = (id: string) => id.startsWith(DRIVER_PREFIX);

const teamById = new Map(F1_TEAMS.map((t) => [t.id, t]));

/** Команды F1 как записи каталога: подпись — пилоты команды */
export function f1Teams(lang: Lang): Team[] {
  return F1_TEAMS.map((t) => ({
    id: TEAM_PREFIX + t.id,
    sport: "f1",
    name: t[lang],
    short: t.short,
    logo: teamLogoUrl(t.media),
    league: F1_DRIVERS.filter((d) => d.team === t.id).map((d) => d[lang].split(" ").pop()).join(", "),
    color: t.color,
    textColor: t.text,
  }));
}

/** Пилоты F1 как записи каталога: в кружке — номер на цвете команды, подпись — команда */
export function f1Drivers(lang: Lang): Team[] {
  return F1_DRIVERS.map((d) => {
    const team = teamById.get(d.team)!;
    return {
      id: DRIVER_PREFIX + d.id,
      sport: "f1",
      name: d[lang],
      short: String(d.number),
      league: team[lang],
      logo: photoUrl(d.photo),
      photo: true,
      color: team.color,
      textColor: team.text,
    };
  });
}

/** Запись пилота или команды по id на нужном языке (для смены языка в сохранённом профиле) */
export function f1PickById(id: string, lang: Lang): Team | undefined {
  return [...f1Drivers(lang), ...f1Teams(lang)].find((t) => t.id === id);
}

/** Выбрал ли человек хоть одного пилота или команду F1 */
export const hasF1Picks = (profile: Pick<Profile, "teams">) => profile.teams.some(isF1Pick);
