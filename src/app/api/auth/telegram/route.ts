import { NextResponse, type NextRequest } from "next/server";
import { validateInitData } from "@/lib/initdata";

/** POST /api/auth/telegram — проверяет initData. Без TELEGRAM_BOT_TOKEN работает в мок-режиме. */
export async function POST(req: NextRequest) {
  const { initData } = (await req.json().catch(() => ({}))) as { initData?: string };
  if (!initData) return NextResponse.json({ ok: false, reason: "no initData" }, { status: 400 });

  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return NextResponse.json({ ok: true, mock: true });

  const res = validateInitData(initData, token);
  if (!res.ok) {
    console.warn("[auth] Telegram: подпись initData не прошла проверку:", res.reason);
    return NextResponse.json(res, { status: 401 });
  }
  console.log("[auth] Telegram: вход подтверждён, пользователь", res.user?.id);
  // TODO: создать/найти пользователя в сервисе пользователей и выдать сессию.
  return NextResponse.json({ ok: true, user: res.user });
}
