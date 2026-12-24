/**
 * Команды бота: /start, /today, /next, /mute, /language, /help, /privacy, /delete. Выбор в /mute, /language
 * и подтверждение /delete — кнопками под сообщением. /stats — статистика, отвечает только владельцу (OWNER_TELEGRAM_ID). Сообщения забираются долгим опросом getUpdates, поэтому публичный адрес (webhook) не нужен — работает и с компьютера.
 */
import type { Profile } from "@/lib/types";
import type { TelegramUser } from "@/lib/telegram";
import { dayKey, formatDayMonth, formatTime } from "@/lib/time";
import { db } from "../db";
import { detectLang, isLang, LANGS, type Lang } from "@/lib/i18n";
import { appUrl, tg, editMessage, sendMessage, escapeHtml, type InlineButton } from "../telegram-bot";
import { getStats, isOwner, ownerId } from "../stats";
import { deleteUser, mutedUntil, setLanguage, setMute, touchUser } from "../users-repo";
import { digestText, langOf, nextEvent } from "./plan";
import { PRIVACY_URL, syncBotProfile } from "./bot-profile";
import { futureEvents, openButtons, upcomingEvents } from "./run";

interface Update {
  update_id: number;
  message?: { chat: { id: number; type: string }; from?: TelegramUser; text?: string };
  /** Нажатие кнопки под сообщением бота */
  callback_query?: {
    id: string;
    from: TelegramUser;
    data?: string;
    message?: { message_id: number; chat: { id: number; type: string } };
  };
}

const DELETE_YES = "delete:yes";
const DELETE_NO = "delete:no";
const DAY_MS = 24 * 3600_000;

const COMMANDS: Record<Lang, { command: string; description: string }[]> = {
  ru: [
    { command: "today", description: "Что сегодня" },
    { command: "next", description: "Ближайшее событие" },
    { command: "mute", description: "Пауза уведомлений" },
    { command: "language", description: "Язык / Language" },
    { command: "start", description: "Открыть расписание" },
    { command: "help", description: "Что умеет бот" },
    { command: "privacy", description: "Какие данные хранятся" },
    { command: "delete", description: "Удалить мои данные" },
  ],
  en: [
    { command: "today", description: "What's on today" },
    { command: "next", description: "Next event" },
    { command: "mute", description: "Pause notifications" },
    { command: "language", description: "Language / Язык" },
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
      "/today — что сегодня, /next — ближайшее событие.",
      "/mute — пауза уведомлений, /language — язык.",
      "/privacy — какие данные хранятся, /delete — удалить их.",
    ].join("\n"),
    hello: (name: string) => `Привет${name ? `, ${name}` : ""}! Это <b>Aconite</b> — расписание футбола, F1, CS2 и Dota 2 в твоём часовом поясе.`,
    setupFirst: "Сначала открой приложение и выбери дисциплины и команды.",
    nothingToday: "Сегодня по твоим командам и турнирам больше ничего нет.",
    nothingNext: "В ближайшее время по твоим командам и турнирам ничего не запланировано.",
    muteAsk: "На сколько выключить уведомления? Дайджест, напоминания и результаты приходить не будут, команды продолжат работать.",
    muteDay: "На день",
    muteWeek: "На неделю",
    muteForever: "Пока не включу",
    muteOff: "Включить уведомления",
    muted: (until: string | null) => `🔕 Уведомления выключены${until ? ` до ${until}` : ", пока не включишь"}.`,
    unmuted: "🔔 Уведомления снова приходят — те, что включены в приложении.",
    languageAsk: "Язык бота и приложения:",
    languageSet: "Готово, теперь бот и приложение на русском.",
    failed: "Что-то пошло не так. Попробуй ещё раз чуть позже.",
    unknown: "Не знаю такой команды. /help — что я умею.",
    privacy: `Я храню твой Telegram ID, имя, username, язык Telegram и настройки (часовой пояс, дисциплины, команды, уведомления и их пауза). Ещё — когда ты заходишь, но в статистике видны только общие числа, без имён. Телефона и переписки у меня нет.\n\nПодробно — <a href="${PRIVACY_URL}">политика конфиденциальности</a>.\n/delete — удалить всё.`,
    deleteAsk: "Удалить твой профиль? Пропадут часовой пояс, дисциплины, команды, настройки уведомлений и история отправленных сообщений. Вернуть их будет нельзя.",
    deleteYes: "Удалить",
    deleteNo: "Отмена",
    deleteCancelled: "Профиль не удалён, всё осталось как было.",
    deleteFailed: "Не получилось удалить профиль. Попробуй ещё раз чуть позже: /delete",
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
      "/today — what's on today, /next — the next event.",
      "/mute — pause notifications, /language — language.",
      "/privacy — what data is stored, /delete — delete it.",
    ].join("\n"),
    hello: (name: string) => `Hi${name ? `, ${name}` : ""}! This is <b>Aconite</b> — football, F1, CS2 and Dota 2 schedule in your time zone.`,
    setupFirst: "Open the app first and pick your sports and teams.",
    nothingToday: "Nothing else today for your teams and tournaments.",
    nothingNext: "Nothing is scheduled for your teams and tournaments in the near future.",
    muteAsk: "How long should notifications be off? No digest, reminders or results will arrive; commands keep working.",
    muteDay: "For a day",
    muteWeek: "For a week",
    muteForever: "Until I turn on",
    muteOff: "Turn notifications on",
    muted: (until: string | null) => `🔕 Notifications are off ${until ? `until ${until}` : "until you turn them on"}.`,
    unmuted: "🔔 Notifications are back on — the ones enabled in the app.",
    languageAsk: "Bot and app language:",
    languageSet: "Done, the bot and the app are now in English.",
    failed: "Something went wrong. Please try again a bit later.",
    unknown: "I don't know that command. /help — what I can do.",
    privacy: `I store your Telegram ID, name, username, Telegram language and your settings (time zone, sports, teams, notifications and their pause). I also note when you last visited, but the statistics show only totals, without names. I have no phone number and no chats.\n\nDetails: <a href="${PRIVACY_URL}">privacy policy</a>.\n/delete — delete everything.`,
    deleteAsk: "Delete your profile? Your time zone, sports, teams, notification settings and message history will be removed. This can't be undone.",
    deleteYes: "Delete",
    deleteNo: "Cancel",
    deleteCancelled: "Your profile was not deleted, nothing has changed.",
    deleteFailed: "Couldn't delete your profile. Please try again a bit later: /delete",
    deleted: "Done: your profile and notification history are deleted and I won't message you anymore. If you open the app again or tap /start, a new profile will be created.",
    nothingToDelete: "I don't have any of your data — nothing to delete.",
  },
};

async function profileOf(userId: number): Promise<Profile | null> {
  const { rows } = await db().query<{ profile: Profile | null }>("SELECT profile FROM users WHERE telegram_id = $1", [userId]);
  return rows[0]?.profile ?? null;
}

interface Reply {
  text: string;
  buttons?: InlineButton[][];
}

/** Состояние паузы и кнопка «Включить» — для /mute и после выбора срока */
function mutedReply(until: Date | "infinity", profile: Profile, lang: Lang): Reply {
  const t = TEXT[lang];
  const label = until === "infinity" ? null : `${formatTime(until, profile.tz)}, ${formatDayMonth(dayKey(until, profile.tz), lang)}`;
  return { text: t.muted(label), buttons: [[{ text: t.muteOff, callback_data: "mute:off" }]] };
}

/** Действие кнопки. null — кнопка неизвестна (например, из старой версии бота) */
async function onButton(from: TelegramUser, data: string, profile: Profile | null, lang: Lang): Promise<Reply | null> {
  const t = TEXT[lang];
  const [action, arg] = data.split(":");

  if (data === DELETE_NO) return { text: t.deleteCancelled };
  if (data === DELETE_YES) return { text: (await deleteUser(from.id)) ? t.deleted : t.nothingToDelete };

  if (action === "lang" && isLang(arg)) {
    await touchUser(from);
    await setLanguage(from.id, arg);
    return { text: TEXT[arg].languageSet };
  }

  if (action === "mute") {
    if (!profile?.onboarded) return { text: t.setupFirst };
    if (arg === "off") {
      await setMute(from.id, null);
      return { text: t.unmuted };
    }
    const until =
      arg === "day" ? new Date(Date.now() + DAY_MS) : arg === "week" ? new Date(Date.now() + 7 * DAY_MS) : arg === "forever" ? "infinity" : null;
    if (!until) return null;
    await setMute(from.id, until);
    return mutedReply(until, profile, lang);
  }
  return null;
}

/** Нажатие кнопки под сообщением бота: вопрос заменяется ответом */
async function handleButton(q: NonNullable<Update["callback_query"]>, log: (s: string) => void) {
  // Убрать «часики» с кнопки; не вышло — не страшно
  await tg("answerCallbackQuery", { callback_query_id: q.id }).catch(() => {});
  if (!q.data) return;
  if (q.message && q.message.chat.type !== "private") return;

  let lang = detectLang(q.from.language_code);
  let reply: Reply | null;
  try {
    const profile = await profileOf(q.from.id);
    if (profile?.lang) lang = langOf(profile);
    reply = await onButton(q.from, q.data, profile, lang);
  } catch (err) {
    log(`✘ бот: кнопка ${q.data}: ${err instanceof Error ? err.message || err.name : err}`);
    reply = { text: q.data === DELETE_YES ? TEXT[lang].deleteFailed : TEXT[lang].failed };
  }
  if (!reply) return;
  // Вопрос заменяем ответом, чтобы кнопки нельзя было нажать ещё раз; старое сообщение Telegram менять не даёт
  try {
    if (!q.message) throw new Error("no message");
    await editMessage(q.from.id, q.message.message_id, reply.text, reply.buttons);
  } catch {
    await sendMessage(q.from.id, reply.text, reply.buttons);
  }
}

async function handle(u: Update, log: (s: string) => void) {
  if (u.callback_query) return handleButton(u.callback_query, log);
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

  if (cmd === "/next") {
    if (!profile?.onboarded) {
      await sendMessage(chat, t.setupFirst, await buttons());
      return;
    }
    const now = new Date();
    const next = nextEvent(profile, await futureEvents(now, lang), now);
    await sendMessage(chat, next?.html ?? t.nothingNext, await openButtons(next?.eventId, lang));
    return;
  }

  if (cmd === "/mute") {
    if (!profile?.onboarded) {
      await sendMessage(chat, t.setupFirst, await buttons());
      return;
    }
    const until = await mutedUntil(msg.from.id);
    const reply: Reply = until
      ? mutedReply(until, profile, lang)
      : {
          text: t.muteAsk,
          buttons: [
            [
              { text: t.muteDay, callback_data: "mute:day" },
              { text: t.muteWeek, callback_data: "mute:week" },
            ],
            [{ text: t.muteForever, callback_data: "mute:forever" }],
          ],
        };
    await sendMessage(chat, reply.text, reply.buttons);
    return;
  }

  if (cmd === "/language") {
    await sendMessage(chat, t.languageAsk, [
      LANGS.map((l) => ({ text: l.id === lang ? `✓ ${l.label}` : l.label, callback_data: `lang:${l.id}` })),
    ]);
    return;
  }

  if (cmd === "/privacy") {
    await sendMessage(chat, t.privacy);
    return;
  }

  if (cmd === "/delete") {
    const { rowCount } = await db().query("SELECT 1 FROM users WHERE telegram_id = $1", [msg.from.id]);
    if (!rowCount) await sendMessage(chat, t.nothingToDelete);
    else
      await sendMessage(chat, t.deleteAsk, [
        [
          { text: t.deleteYes, callback_data: DELETE_YES },
          { text: t.deleteNo, callback_data: DELETE_NO },
        ],
      ]);
    return;
  }

  if (cmd === "/help") {
    await sendMessage(chat, t.help, await buttons());
    return;
  }

  // Остальным — тот же ответ, что и на любую незнакомую команду
  if (cmd === "/stats" && isOwner(msg.from.id)) {
    const [s, base] = await Promise.all([getStats(), appUrl()]);
    await sendMessage(
      chat,
      `<b>Статистика</b>\nЗаходили сегодня: ${s.visitedToday}, за неделю: ${s.visitedWeek}\nВсего людей: ${s.total}, новых за неделю: ${s.newWeek}`,
      base ? [[{ text: "Открыть статистику", web_app: { url: `${base.replace(/\/$/, "")}/stats` } }]] : undefined,
    );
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
  // /stats в меню команд — только в чате владельца
  const owner = ownerId();
  if (owner) {
    const scope = { type: "chat", chat_id: owner };
    const stats = { command: "stats", description: "Статистика бота" };
    await tg("setMyCommands", { commands: [...COMMANDS.ru, stats], scope }).catch(() => {});
    await tg("setMyCommands", { commands: [...COMMANDS.en, stats], scope, language_code: "en" }).catch(() => {});
  }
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
      const updates = await tg<Update[]>("getUpdates", { offset, timeout: 25, allowed_updates: ["message", "callback_query"] }, 35_000);
      for (const u of updates) {
        if (u.update_id < offset) continue;
        offset = u.update_id + 1;
        // Сначала отмечаем, потом отвечаем: лучше не ответить на сбойное сообщение, чем ответить дважды
        await saveOffset(offset);
        try {
          await handle(u, log);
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
