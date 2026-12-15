import { NextResponse, type NextRequest } from "next/server";
import { getMockEvents } from "@/lib/mock-events";
import { isValidTimezone } from "@/lib/time";

export const dynamic = "force-dynamic";

/** GET /api/events — события в UTC. tz нужен только моку, чтобы «привязать» дни. */
export function GET(req: NextRequest) {
  const tz = req.nextUrl.searchParams.get("tz") ?? "Europe/Prague";
  const events = getMockEvents(isValidTimezone(tz) ? tz : "UTC");
  return NextResponse.json({ events });
}
