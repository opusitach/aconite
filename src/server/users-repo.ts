import type { Lang } from "@/lib/i18n";
import type { TelegramUser } from "@/lib/telegram";
import { db } from "./db";

/**
 * rev — метка записи пользователя: «момент создания.номер правки ботом». После /delete запись создаётся заново
 * с другим моментом, после /language растёт номер. Так открытое приложение узнаёт, что профиль удалён
 * или изменён через бота, и не возвращает на сервер свою старую копию.
 */
const REV = "((extract(epoch FROM created_at) * 1000000)::bigint::text || '.' || bot_rev)";

/** Создать пользователя при первом входе или обновить имя и время последнего визита. Возвращает сохранённый профиль. */
export async function touchUser(u: TelegramUser): Promise<{ profile: unknown | null; rev: string }> {
  const { rows } = await db().query<{ profile: unknown | null; rev: string }>(
    `INSERT INTO users (telegram_id, username, first_name, language_code)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (telegram_id) DO UPDATE SET
       username = EXCLUDED.username, first_name = EXCLUDED.first_name,
       language_code = EXCLUDED.language_code, last_seen_at = now()
     RETURNING profile, ${REV} AS rev`,
    [u.id, u.username ?? null, u.first_name ?? "", u.language_code ?? null],
  );
  return rows[0];
}

/**
 * Сохранить профиль существующего пользователя. false — записи нет или она уже другая (профиль удалили или изменили через бота).
 * Без rev (приложение, открытое до обновления) проверяется только то, что запись есть.
 */
export async function saveProfile(telegramId: number, profile: unknown, rev?: string): Promise<boolean> {
  const { rowCount } = await db().query(
    `UPDATE users SET profile = $2, updated_at = now(), last_seen_at = now()
     WHERE telegram_id = $1 AND ($3::text IS NULL OR ${REV} = $3)`,
    [telegramId, JSON.stringify(profile), rev ?? null],
  );
  return Boolean(rowCount);
}

/** Язык из команды бота. Профиля ещё нет — сохраняем только язык, остальное приложение дополнит при настройке. */
export async function setLanguage(telegramId: number, lang: Lang): Promise<void> {
  await db().query(
    `UPDATE users SET profile = COALESCE(profile, '{}') || jsonb_build_object('lang', $2::text),
       bot_rev = bot_rev + 1, updated_at = now() WHERE telegram_id = $1`,
    [telegramId, lang],
  );
}

/** Пауза уведомлений до until ("infinity" — пока не включат сами, null — снять). false — пользователя нет. */
export async function setMute(telegramId: number, until: Date | "infinity" | null): Promise<boolean> {
  const { rowCount } = await db().query("UPDATE users SET muted_until = $2 WHERE telegram_id = $1", [telegramId, until]);
  return Boolean(rowCount);
}

/** До какого момента действует пауза; null — уведомления включены */
export async function mutedUntil(telegramId: number): Promise<Date | "infinity" | null> {
  const { rows } = await db().query<{ forever: boolean; until: Date }>(
    `SELECT NOT isfinite(muted_until) AS forever, muted_until AS until
     FROM users WHERE telegram_id = $1 AND muted_until > now()`,
    [telegramId],
  );
  return rows[0] ? (rows[0].forever ? "infinity" : rows[0].until) : null;
}

/** Удалить пользователя; журнал уведомлений удаляется каскадом. false — удалять было нечего. */
export async function deleteUser(telegramId: number): Promise<boolean> {
  const { rowCount } = await db().query("DELETE FROM users WHERE telegram_id = $1", [telegramId]);
  return Boolean(rowCount);
}
