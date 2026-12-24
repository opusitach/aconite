import { after, NextResponse, type NextRequest } from "next/server";
import { hasDatabase } from "@/server/db";
import { countVisit } from "@/server/stats";
import { authFromRequest } from "@/server/telegram-auth";
import { saveProfile, touchUser } from "@/server/users-repo";

export const dynamic = "force-dynamic";

/** Профиль больше этого — точно не настоящий (обычный весит 1–5 КБ) */
const MAX_BYTES = 64 * 1024;

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const isStrArr = (v: unknown) => Array.isArray(v) && v.every((x) => typeof x === "string");

/** Минимальная проверка формы: сохраняем только то, что похоже на профиль приложения */
function looksLikeProfile(p: unknown): boolean {
  return (
    isObj(p) &&
    typeof p.onboarded === "boolean" &&
    typeof p.tz === "string" &&
    isStrArr(p.sports) &&
    isStrArr(p.teams) &&
    isObj(p.teamCache) &&
    isObj(p.digest) &&
    isObj(p.reminders) &&
    isObj(p.eventReminders)
  );
}

function guard(req: NextRequest) {
  if (!hasDatabase()) return { error: NextResponse.json({ error: "no database" }, { status: 503 }) };
  const auth = authFromRequest(req);
  if (!auth.ok) return { error: NextResponse.json({ error: auth.reason }, { status: auth.status }) };
  return { user: auth.user };
}

/** GET /api/profile — профиль пользователя Telegram (null, если ещё не сохранялся или удалён) и метка записи rev. Заодно регистрирует пользователя. */
export async function GET(req: NextRequest) {
  const g = guard(req);
  if (g.error) return g.error;
  try {
    const saved = await touchUser(g.user);
    // Счёт посещений — уже после ответа: открытие приложения он не задерживает и сломать не может
    after(() => countVisit(g.user.id).catch((err) => console.error("[stats] посещение:", err instanceof Error ? err.message || err.name : err)));
    return NextResponse.json(saved);
  } catch (err) {
    console.error("[profile] GET:", err instanceof Error ? err.message || err.name : err);
    return NextResponse.json({ error: "db error" }, { status: 503 });
  }
}

/** PUT /api/profile — сохранить профиль целиком. 409 — профиль удалили или изменили через бота, пока приложение было открыто. */
export async function PUT(req: NextRequest) {
  const g = guard(req);
  if (g.error) return g.error;
  const text = await req.text();
  if (text.length > MAX_BYTES) return NextResponse.json({ error: "too large" }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "bad json" }, { status: 400 });
  }
  const profile = isObj(body) ? body.profile : undefined;
  const rev = isObj(body) && typeof body.rev === "string" ? body.rev : undefined;
  if (!looksLikeProfile(profile)) return NextResponse.json({ error: "bad profile" }, { status: 400 });
  try {
    if (!(await saveProfile(g.user.id, profile, rev))) return NextResponse.json({ error: "stale" }, { status: 409 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[profile] PUT:", err instanceof Error ? err.message || err.name : err);
    return NextResponse.json({ error: "db error" }, { status: 503 });
  }
}
