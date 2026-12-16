import { NextResponse, type NextRequest } from "next/server";
import { SPORTS } from "@/lib/catalog";
import type { SportId } from "@/lib/types";
import { findTeams } from "@/server/teams-service";

export const dynamic = "force-dynamic";

const KNOWN = new Set<string>(SPORTS.map((s) => s.id));

/** GET /api/teams?sports=football,cs2&q=arse&limit=30&league=АПЛ — каталог команд (limit — на каждую дисциплину, league — вкладка лиги). */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const sports = (sp.get("sports") ?? "").split(",").filter((s) => KNOWN.has(s)) as SportId[];
  const q = (sp.get("q") ?? "").slice(0, 50);
  const league = (sp.get("league") ?? "").slice(0, 40);
  const limit = Math.min(Math.max(Number(sp.get("limit")) || 30, 1), 100);
  if (!sports.length) return NextResponse.json({ teams: [] });
  return NextResponse.json({ teams: await findTeams(sports, q, limit, league) });
}
