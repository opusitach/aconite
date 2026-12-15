import { type NextRequest } from "next/server";
import { getMockEvents } from "@/lib/mock-events";
import { isValidTimezone } from "@/lib/time";
import { eventSubtitle } from "@/lib/events";

export const dynamic = "force-dynamic";

const icsDate = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (s: string) => s.replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n");

/** GET /api/events/:id/ics — экспорт события в календарь. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const tz = req.nextUrl.searchParams.get("tz") ?? "Europe/Prague";
  const e = getMockEvents(isValidTimezone(tz) ? tz : "UTC").find((x) => x.id === id);
  if (!e) return new Response("Not found", { status: 404 });

  const start = new Date(e.startsAt);
  const end = new Date(start.getTime() + e.durationMin * 60_000);
  const body = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Aconite//Schedule//RU",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${e.id}@aconite`,
    `DTSTAMP:${icsDate(new Date())}`,
    `DTSTART:${icsDate(start)}`,
    `DTEND:${icsDate(end)}`,
    `SUMMARY:${esc(e.sport === "f1" ? `${e.title} · ${e.tournament}` : e.title)}`,
    `DESCRIPTION:${esc(eventSubtitle(e))}`,
    `LOCATION:${esc(e.venue.city)}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT1H",
    "ACTION:DISPLAY",
    `DESCRIPTION:${esc(e.title)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  return new Response(body, {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": `attachment; filename="${e.id}.ics"`,
    },
  });
}
