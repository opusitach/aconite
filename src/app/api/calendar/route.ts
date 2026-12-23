import { NextResponse, type NextRequest } from "next/server";
import { getCalendar } from "@/server/events-service";

export const dynamic = "force-dynamic";

/** GET /api/calendar?lang=en — события на 4 месяца вперёд в коротком виде (календарь). База недоступна — 503 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  try {
    const events = await getCalendar(sp.get("tz") ?? "UTC", new Date(), sp.get("lang") === "en" ? "en" : "ru");
    return NextResponse.json({ events }, { headers: { "cache-control": "public, max-age=300" } });
  } catch {
    return NextResponse.json({ events: [] }, { status: 503 });
  }
}
