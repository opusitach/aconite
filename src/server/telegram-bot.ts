/** Минимальный клиент Telegram Bot API (только то, что нужно уведомлениям и командам). */

export class TelegramError extends Error {
  constructor(
    public method: string,
    public code: number,
    description: string,
    public retryAfter?: number,
  ) {
    super(`${method}: ${code} ${description}`);
  }
  /** Пользователь заблокировал бота или ни разу его не запускал — писать ему бесполезно */
  get forbidden() {
    return this.code === 403;
  }
}

export async function tg<T>(method: string, body?: unknown, timeoutMs = 20_000): Promise<T> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN не задан");
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body ?? {}),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = (await res.json()) as {
    ok: boolean;
    result: T;
    error_code?: number;
    description?: string;
    parameters?: { retry_after?: number };
  };
  if (!data.ok) throw new TelegramError(method, data.error_code ?? res.status, data.description ?? "", data.parameters?.retry_after);
  return data.result;
}

export const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export interface InlineButton {
  text: string;
  web_app?: { url: string };
  url?: string;
  /** Нажатие придёт боту как callback_query с этими данными */
  callback_data?: string;
}

/** Отправить сообщение (HTML). При лимите Telegram (429) ждёт и повторяет один раз. */
export async function sendMessage(chatId: number, html: string, buttons?: InlineButton[][]): Promise<void> {
  const body = {
    chat_id: chatId,
    text: html,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
    ...(buttons?.length ? { reply_markup: { inline_keyboard: buttons } } : {}),
  };
  try {
    await tg("sendMessage", body);
  } catch (err) {
    if (err instanceof TelegramError && err.code === 429) {
      await new Promise((r) => setTimeout(r, ((err.retryAfter ?? 1) + 1) * 1000));
      await tg("sendMessage", body);
    } else throw err;
  }
}

/** Заменить текст своего сообщения; прежние кнопки под ним исчезают */
export async function editMessage(chatId: number, messageId: number, html: string, buttons?: InlineButton[][]): Promise<void> {
  await tg("editMessageText", {
    chat_id: chatId,
    message_id: messageId,
    text: html,
    parse_mode: "HTML",
    ...(buttons?.length ? { reply_markup: { inline_keyboard: buttons } } : {}),
  });
}

let appUrlCache: { url: string | null; at: number } | undefined;

/**
 * Адрес мини-приложения — тот, что стоит на кнопке меню бота (её ставит npm run tg, позже — сервер).
 * Нужен для кнопок «Открыть» в сообщениях. Кэш на 5 минут: адрес туннеля меняется при перезапуске.
 */
export async function appUrl(): Promise<string | null> {
  if (appUrlCache && Date.now() - appUrlCache.at < 5 * 60_000) return appUrlCache.url;
  let url: string | null = process.env.APP_URL || null;
  if (!url) {
    try {
      const btn = await tg<{ type: string; web_app?: { url: string } }>("getChatMenuButton");
      url = btn.type === "web_app" && btn.web_app ? btn.web_app.url.replace(/\/$/, "") : null;
    } catch {
      url = null;
    }
  }
  appUrlCache = { url, at: Date.now() };
  return url;
}
