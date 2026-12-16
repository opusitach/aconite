import { NextResponse, type NextRequest } from "next/server";
import { getEvents } from "@/server/events-service";

export const dynamic = "force-dynamic";

/** GET /api/events — события в UTC из сервиса событий (БД, а без неё — мок). tz нужен только моку. */
export async function GET(req: NextRequest) {
  const tz = req.nextUrl.searchParams.get("tz") ?? "Europe/Prague";
  const lang = req.nextUrl.searchParams.get("lang") === "en" ? "en" : "ru";
  const { events, source } = await getEvents(tz, new Date(), lang);
  return NextResponse.json({ events }, { headers: { "x-events-source": source } });
}
