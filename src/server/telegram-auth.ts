import type { NextRequest } from "next/server";
import { validateInitData } from "@/lib/initdata";
import type { TelegramUser } from "@/lib/telegram";

export type AuthResult = { ok: true; user: TelegramUser } | { ok: false; status: number; reason: string };

/** initData живёт столько, сколько открыто приложение; через неделю просим открыть его заново */
const MAX_AGE_SEC = 7 * 24 * 3600;

/**
 * Кто делает запрос. Клиент присылает подписанный Telegram initData в заголовке
 * `Authorization: tma <initData>`; подпись проверяется токеном бота на каждом запросе.
 */
export function authFromRequest(req: NextRequest): AuthResult {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return { ok: false, status: 503, reason: "TELEGRAM_BOT_TOKEN не задан" };

  const header = req.headers.get("authorization") ?? "";
  if (!header.startsWith("tma ")) return { ok: false, status: 401, reason: "no initData" };

  const res = validateInitData(header.slice(4), token, MAX_AGE_SEC);
  if (!res.ok) return { ok: false, status: 401, reason: res.reason };
  const user = res.user as TelegramUser | undefined;
  if (!user || typeof user.id !== "number") return { ok: false, status: 401, reason: "no user" };
  return { ok: true, user };
}
