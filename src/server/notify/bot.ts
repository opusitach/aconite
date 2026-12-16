/**
 * Команды бота: /start, /today, /help. Сообщения забираются долгим опросом getUpdates,
 * поэтому публичный адрес (webhook) не нужен — работает и с компьютера.
 */
import type { Profile } from "@/lib/types";
import type { TelegramUser } from "@/lib/telegram";
import { dayKey } from "@/lib/time";
import { db } from "../db";
import { tg, sendMessage, escapeHtml } from "../telegram-bot";
import { touchUser } from "../users-repo";
import { digestText } from "./plan";
import { openButtons, upcomingEvents } from "./run";

interface Update {
  update_id: number;
  message?: { chat: { id: number; type: string }; from?: TelegramUser; text?: string };
}

const COMMANDS = [
  { command: "today", description: "Что сегодня" },
  { command: "start", description: "Открыть расписание" },
  { command: "help", description: "Что умеет бот" },
];

const HELP = [
  "Я присылаю расписание твоих команд и турниров:",
  "• <b>дайджест</b> — каждое утро, что сегодня;",
  "• <b>напоминания</b> — перед матчами выбранных команд и сессиями F1;",
  "• <b>анонс выходных</b> — в пятницу вечером.",
  "",
  "Время, команды и уведомления настраиваются в приложении — кнопка «Расписание» внизу.",
  "/today — что сегодня.",
].join("\n");

async function profileOf(userId: number): Promise<Profile | null> {
  const { rows } = await db().query<{ profile: Profile | null }>("SELECT profile FROM users WHERE telegram_id = $1", [userId]);
  return rows[0]?.profile ?? null;
}

async function handle(u: Update) {
  const msg = u.message;
  if (!msg?.text || !msg.from || msg.chat.type !== "private") return;
  const cmd = msg.text.trim().split(/\s+/)[0].replace(/@\w+$/, "").toLowerCase();
  const chat = msg.chat.id;

  if (cmd === "/start") {
    await touchUser(msg.from);
    // Снова запустил бота — снова можно писать
    await db().query("UPDATE users SET blocked_at = NULL WHERE telegram_id = $1", [msg.from.id]);
    const name = escapeHtml(msg.from.first_name || "");
    await sendMessage(
      chat,
      `Привет${name ? `, ${name}` : ""}! Это <b>Aconite</b> — расписание футбола, F1, CS2 и Dota 2 в твоём часовом поясе.\n\n${HELP}`,
      await openButtons(),
    );
    return;
  }

  if (cmd === "/today") {
    const profile = await profileOf(msg.from.id);
    if (!profile?.onboarded) {
      await sendMessage(chat, "Сначала открой приложение и выбери дисциплины и команды.", await openButtons());
      return;
    }
    const now = new Date();
    const html = digestText(profile, await upcomingEvents(now), dayKey(now, profile.tz), now);
    await sendMessage(chat, html ?? "Сегодня по твоим командам и турнирам больше ничего нет.", await openButtons());
    return;
  }

  if (cmd === "/help") {
    await sendMessage(chat, HELP, await openButtons());
    return;
  }

  if (cmd.startsWith("/")) await sendMessage(chat, "Не знаю такой команды. /help — что я умею.");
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
  await tg("setMyCommands", { commands: COMMANDS }).catch(() => {});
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
