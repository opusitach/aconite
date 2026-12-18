/**
 * Команды бота: /start, /today, /help. Сообщения забираются долгим опросом getUpdates,
 * поэтому публичный адрес (webhook) не нужен — работает и с компьютера.
 */
import type { Profile } from "@/lib/types";
import type { TelegramUser } from "@/lib/telegram";
import { dayKey } from "@/lib/time";
import { db } from "../db";
import { detectLang, type Lang } from "@/lib/i18n";
import { tg, sendMessage, escapeHtml } from "../telegram-bot";
import { touchUser } from "../users-repo";
import { digestText, langOf } from "./plan";
import { PRIVACY_URL, syncBotProfile } from "./bot-profile";
import { openButtons, upcomingEvents } from "./run";

interface Update {
  update_id: number;
  message?: { chat: { id: number; type: string }; from?: TelegramUser; text?: string };
}

const COMMANDS: Record<Lang, { command: string; description: string }[]> = {
  ru: [
    { command: "today", description: "Что сегодня" },
    { command: "start", description: "Открыть расписание" },
    { command: "help", description: "Что умеет бот" },
    { command: "privacy", description: "Какие данные хранятся" },
    { command: "delete", description: "Удалить мои данные" },
  ],
  en: [
    { command: "today", description: "What's on today" },
    { command: "start", description: "Open the schedule" },
    { command: "help", description: "What the bot can do" },
    { command: "privacy", description: "What data is stored" },
    { command: "delete", description: "Delete my data" },
  ],
};

const TEXT = {
  ru: {
    help: [
      "Я присылаю расписание твоих команд и турниров:",
      "• <b>дайджест</b> — каждое утро, что сегодня;",
      "• <b>напоминания</b> — перед матчами выбранных команд и сессиями F1;",
      "• <b>результаты</b> — итог матча твоей команды и сессии F1.",
      "",
      "Время, команды, уведомления и язык настраиваются в приложении — кнопка «Расписание» внизу.",
      "/today — что сегодня.",
      "/privacy — какие данные хранятся, /delete — удалить их.",
    ].join("\n"),
    hello: (name: string) => `Привет${name ? `, ${name}` : ""}! Это <b>Aconite</b> — расписание футбола, F1, CS2 и Dota 2 в твоём часовом поясе.`,
    setupFirst: "Сначала открой приложение и выбери дисциплины и команды.",
    nothingToday: "Сегодня по твоим командам и турнирам больше ничего нет.",
    unknown: "Не знаю такой команды. /help — что я умею.",
    privacy: `Я храню твой Telegram ID, имя, username, язык Telegram и настройки из приложения (часовой пояс, дисциплины, команды, уведомления). Больше ничего: ни телефона, ни переписки.\n\nПодробно — <a href="${PRIVACY_URL}">политика конфиденциальности</a>.\n/delete — удалить всё.`,
    deleted: "Готово: твой профиль и история уведомлений удалены, писать тебе я больше не буду. Если снова откроешь приложение или нажмёшь /start, профиль создастся заново.",
    nothingToDelete: "У меня нет твоих данных — удалять нечего.",
  },
  en: {
    help: [
      "I send the schedule of your teams and tournaments:",
      "• <b>digest</b> — every morning, what's on today;",
      "• <b>reminders</b> — before your teams' matches and F1 sessions;",
      "• <b>results</b> — your team's final score and F1 session results.",
      "",
      "Time zone, teams, notifications and language are set in the app — the “Schedule” button below.",
      "/today — what's on today.",
      "/privacy — what data is stored, /delete — delete it.",
    ].join("\n"),
    hello: (name: string) => `Hi${name ? `, ${name}` : ""}! This is <b>Aconite</b> — football, F1, CS2 and Dota 2 schedule in your time zone.`,
    setupFirst: "Open the app first and pick your sports and teams.",
    nothingToday: "Nothing else today for your teams and tournaments.",
    unknown: "I don't know that command. /help — what I can do.",
    privacy: `I store your Telegram ID, name, username, Telegram language and your app settings (time zone, sports, teams, notifications). Nothing else: no phone number, no chats.\n\nDetails: <a href="${PRIVACY_URL}">privacy policy</a>.\n/delete — delete everything.`,
    deleted: "Done: your profile and notification history are deleted and I won't message you anymore. If you open the app again or tap /start, a new profile will be created.",
    nothingToDelete: "I don't have any of your data — nothing to delete.",
  },
};

async function profileOf(userId: number): Promise<Profile | null> {
  const { rows } = await db().query<{ profile: Profile | null }>("SELECT profile FROM users WHERE telegram_id = $1", [userId]);
  return rows[0]?.profile ?? null;
}

async function handle(u: Update) {
  const msg = u.message;
  if (!msg?.text || !msg.from || msg.chat.type !== "private") return;
  const cmd = msg.text.trim().split(/\s+/)[0].replace(/@\w+$/, "").toLowerCase();
  const chat = msg.chat.id;
  const profile = cmd.startsWith("/") ? await profileOf(msg.from.id) : null;
  // Язык из профиля, а до онбординга — язык Telegram
  const lang: Lang = profile?.lang ? langOf(profile) : detectLang(msg.from.language_code);
  const t = TEXT[lang];
  const buttons = () => openButtons(undefined, lang);

  if (cmd === "/start") {
    await touchUser(msg.from);
    // Снова запустил бота — снова можно писать
    await db().query("UPDATE users SET blocked_at = NULL WHERE telegram_id = $1", [msg.from.id]);
    const name = escapeHtml(msg.from.first_name || "");
    await sendMessage(chat, `${t.hello(name)}\n\n${t.help}`, await buttons());
    return;
  }

  if (cmd === "/today") {
    if (!profile?.onboarded) {
      await sendMessage(chat, t.setupFirst, await buttons());
      return;
    }
    const now = new Date();
    const html = digestText(profile, await upcomingEvents(now, lang), dayKey(now, profile.tz), now);
    await sendMessage(chat, html ?? t.nothingToday, await buttons());
    return;
  }

  if (cmd === "/privacy") {
    await sendMessage(chat, t.privacy);
    return;
  }

  if (cmd === "/delete") {
    // Уведомления удаляются каскадом (ON DELETE CASCADE)
    const { rowCount } = await db().query("DELETE FROM users WHERE telegram_id = $1", [msg.from.id]);
    await sendMessage(chat, rowCount ? t.deleted : t.nothingToDelete);
    return;
  }

  if (cmd === "/help") {
    await sendMessage(chat, t.help, await buttons());
    return;
  }

  if (cmd.startsWith("/")) await sendMessage(chat, t.unknown);
}

const OFFSET_KEY = "telegram_offset";

async function loadOffset(): Promise<number> {
  const { rows } = await db().query<{ value: string }>("SELECT value FROM bot_state WHERE key = $1", [OFFSET_KEY]);
  return Number(rows[0]?.value) || 0;
}

async function saveOffset(offset: number) {
  await db().query(
    `INSERT INTO bot_state (key, value) VALUES ($1, $2)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    [OFFSET_KEY, String(offset)],
  );
}

/**
 * Бесконечный цикл приёма сообщений. stop() — вернуть false, чтобы закончить.
 * Ошибки не роняют цикл: пауза и повтор.
 */
export async function runBot(alive: () => boolean, log: (s: string) => void) {
  // Русский — по умолчанию, английский — для тех, у кого Telegram на английском
  await tg("setMyCommands", { commands: COMMANDS.ru }).catch(() => {});
  await tg("setMyCommands", { commands: COMMANDS.en, language_code: "en" }).catch(() => {});
  // Имя, «About» и описание на двух языках — вместо ручной правки в BotFather
  await syncBotProfile()
    .then((changed) => changed.length && log(`бот: обновлено — ${changed.join(", ")}`))
    .catch((err) => log(`✘ бот: описание не обновлено: ${err instanceof Error ? err.message : err}`));
  // Если когда-то ставился webhook, getUpdates с ним не работает
  await tg("deleteWebhook").catch(() => {});
  // Telegram подтверждает сообщения только следующим getUpdates. Если планировщик остановили
  // сразу после ответа, при запуске он получил бы то же сообщение снова — поэтому номер
  // последнего обработанного храним в базе и уже отвеченное пропускаем.
  let offset = await loadOffset();
  while (alive()) {
    try {
      const updates = await tg<Update[]>("getUpdates", { offset, timeout: 25, allowed_updates: ["message"] }, 35_000);
      for (const u of updates) {
        if (u.update_id < offset) continue;
        offset = u.update_id + 1;
        // Сначала отмечаем, потом отвечаем: лучше не ответить на сбойное сообщение, чем ответить дважды
        await saveOffset(offset);
        try {
          await handle(u);
        } catch (err) {
          log(`✘ бот: ${err instanceof Error ? err.message : err}`);
        }
      }
    } catch (err) {
      if (!alive()) break;
      const text = err instanceof Error ? err.message : String(err);
      // Второй экземпляр планировщика тоже забирает сообщения — Telegram отвечает 409
      log(text.includes("409") ? "✘ бот: запущен второй планировщик (npm run worker) — оставь один" : `✘ бот: ${text}`);
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
}
