import { NextResponse, type NextRequest } from "next/server";
import { hasDatabase } from "@/server/db";
import { getStats, isOwner } from "@/server/stats";
import { authFromRequest } from "@/server/telegram-auth";

export const dynamic = "force-dynamic";

/** GET /api/stats — общая статистика, только владельцу (OWNER_TELEGRAM_ID). Подпись Telegram проверяется как у /api/profile */
export async function GET(req: NextRequest) {
  const headers = { "cache-control": "no-store" };
  const auth = authFromRequest(req);
  if (!auth.ok) return NextResponse.json({ error: auth.reason }, { status: auth.status, headers });
  if (!isOwner(auth.user.id)) return NextResponse.json({ error: "forbidden" }, { status: 403, headers });
  if (!hasDatabase()) return NextResponse.json({ error: "no database" }, { status: 503, headers });
  try {
    return NextResponse.json(await getStats(), { headers });
  } catch (err) {
    console.error("[stats] GET:", err instanceof Error ? err.message || err.name : err);
    return NextResponse.json({ error: "db error" }, { status: 503, headers });
  }
}
