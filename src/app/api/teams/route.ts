import { NextResponse, type NextRequest } from "next/server";
import { SPORTS } from "@/lib/catalog";
import type { SportId } from "@/lib/types";
import { hasDatabase } from "@/server/db";
import { getTeams } from "@/server/teams-repo";
import { findTeams } from "@/server/teams-service";

export const dynamic = "force-dynamic";

const KNOWN = new Set<string>(SPORTS.map((s) => s.id));

/**
 * GET /api/teams?sports=football,cs2&q=arse&limit=30&league=АПЛ&lang=en — каталог команд
 * (limit — на каждую дисциплину, league — вкладка лиги).
 * GET /api/teams?ids=fb-64,ps-1&lang=en — конкретные команды (обновить названия выбранных при смене языка).
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const lang = sp.get("lang") === "en" ? "en" : "ru";
  const ids = (sp.get("ids") ?? "").split(",").filter(Boolean).slice(0, 200);
  if (ids.length) {
    if (!hasDatabase()) return NextResponse.json({ teams: [] });
    try {
      return NextResponse.json({ teams: await getTeams(ids, lang) });
    } catch {
      return NextResponse.json({ teams: [] }, { status: 503 });
    }
  }
  const sports = (sp.get("sports") ?? "").split(",").filter((s) => KNOWN.has(s)) as SportId[];
  const q = (sp.get("q") ?? "").slice(0, 50);
  const league = (sp.get("league") ?? "").slice(0, 40);
  const limit = Math.min(Math.max(Number(sp.get("limit")) || 30, 1), 100);
  if (!sports.length) return NextResponse.json({ teams: [] });
  try {
    return NextResponse.json({ teams: await findTeams(sports, q, limit, league, lang) });
  } catch {
    return NextResponse.json({ teams: [] }, { status: 503 });
  }
}
