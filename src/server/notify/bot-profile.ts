/**
 * Имя, «About» и описание бота на русском и английском. Выставляются при запуске
 * планировщика, поэтому в BotFather эти поля править не нужно (ручные правки перезапишутся).
 * Telegram ограничивает частоту таких вызовов, поэтому сначала читаем текущее и меняем
 * только то, что отличается.
 */
import { tg } from "../telegram-bot";

export const PRIVACY_URL = "https://github.com/opusitach/aconite/blob/main/docs/privacy.md";

const NAME = "Aconite";

const TEXT = {
  ru: {
    about: "Расписание футбола, F1, CS2 и Dota 2 в твоём часовом поясе. Дайджест и напоминания о матчах.",
    description: [
      "Aconite — личное спортивное расписание прямо в Telegram.",
      "",
      "⚽ Футбол: АПЛ, Ла Лига, Бундеслига, Серия А, Лига 1, Лига чемпионов",
      "🏎 Формула 1: все сессии уик-энда, любимые пилоты и команды",
      "🎮 CS2 и Dota 2",
      "",
      "Всё время — в твоём часовом поясе. Каждое утро дайджест «что сегодня», напоминания перед матчами и результаты твоих команд.",
      "",
      "Нажми «Старт», а затем кнопку «Расписание».",
    ].join("\n"),
  },
  en: {
    about: "Football, F1, CS2 and Dota 2 schedule in your time zone. Daily digest and match reminders.",
    description: [
      "Aconite is your personal sports schedule right in Telegram.",
      "",
      "⚽ Football: Premier League, LaLiga, Bundesliga, Serie A, Ligue 1, Champions League",
      "🏎 Formula 1: every session of the weekend, your favourite drivers and teams",
      "🎮 CS2 and Dota 2",
      "",
      "All times in your time zone. A morning digest of what's on today, reminders before matches and your teams' results.",
      "",
      "Tap “Start”, then the “Schedule” button.",
    ].join("\n"),
  },
};

/** Русский — для всех по умолчанию, английский — для Telegram на английском */
const VARIANTS = [
  { lang: undefined, t: TEXT.ru },
  { lang: "en", t: TEXT.en },
] as const;

async function ensure(getMethod: string, field: string, setMethod: string, value: string, lang?: string) {
  const current = await tg<Record<string, string>>(getMethod, lang ? { language_code: lang } : {});
  if (current[field] === value) return false;
  await tg(setMethod, { [field]: value, ...(lang ? { language_code: lang } : {}) });
  return true;
}

/** Возвращает, что поменялось — для строчки в логе планировщика */
/**
 * На сервере с постоянным адресом (APP_URL) кнопку «Расписание» ставит worker.
 * Без APP_URL кнопкой управляет туннель (npm run tg) — тут её не трогаем.
 */
async function ensureMenuButton(): Promise<boolean> {
  const url = process.env.APP_URL?.trim().replace(/\/$/, "");
  if (!url) return false;
  const btn = await tg<{ type: string; text?: string; web_app?: { url: string } }>("getChatMenuButton");
  if (btn.type === "web_app" && btn.text === "Расписание" && btn.web_app?.url.replace(/\/$/, "") === url) return false;
  await tg("setChatMenuButton", { menu_button: { type: "web_app", text: "Расписание", web_app: { url } } });
  return true;
}

export async function syncBotProfile(): Promise<string[]> {
  const changed: string[] = [];
  if (await ensure("getMyName", "name", "setMyName", NAME)) changed.push("имя");
  for (const { lang, t } of VARIANTS) {
    const tag = lang ?? "ru";
    if (await ensure("getMyShortDescription", "short_description", "setMyShortDescription", t.about, lang)) changed.push(`about (${tag})`);
    if (await ensure("getMyDescription", "description", "setMyDescription", t.description, lang)) changed.push(`описание (${tag})`);
  }
  if (await ensureMenuButton()) changed.push("кнопка «Расписание»");
  return changed;
}
