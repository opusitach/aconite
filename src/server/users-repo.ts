import type { TelegramUser } from "@/lib/telegram";
import { db } from "./db";

/** Создать пользователя при первом входе или обновить имя и время последнего визита. Возвращает сохранённый профиль. */
export async function touchUser(u: TelegramUser): Promise<unknown | null> {
  const { rows } = await db().query<{ profile: unknown }>(
    `INSERT INTO users (telegram_id, username, first_name, language_code)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (telegram_id) DO UPDATE SET
       username = EXCLUDED.username, first_name = EXCLUDED.first_name,
       language_code = EXCLUDED.language_code, last_seen_at = now()
     RETURNING profile`,
    [u.id, u.username ?? null, u.first_name ?? "", u.language_code ?? null],
  );
  return rows[0]?.profile ?? null;
}

export async function saveProfile(telegramId: number, profile: unknown): Promise<void> {
  await db().query(
    `UPDATE users SET profile = $2, updated_at = now(), last_seen_at = now() WHERE telegram_id = $1`,
    [telegramId, JSON.stringify(profile)],
  );
}
