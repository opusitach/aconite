import { NextResponse, type NextRequest } from "next/server";
import { getEvents } from "@/server/events-service";

export const dynamic = "force-dynamic";

/** GET /api/events — события в UTC из сервиса событий. База недоступна — 503 (при разработке — мок, tz нужен только ему). */
export async function GET(req: NextRequest) {
  const tz = req.nextUrl.searchParams.get("tz") ?? "Europe/Prague";
  const lang = req.nextUrl.searchParams.get("lang") === "en" ? "en" : "ru";
  try {
    const { events, source } = await getEvents(tz, new Date(), lang);
    return NextResponse.json({ events }, { headers: { "x-events-source": source } });
  } catch {
    return NextResponse.json({ events: [] }, { status: 503 });
  }
}
