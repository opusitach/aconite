import { type NextRequest } from "next/server";
import { calDate, calEnd, calTitle } from "@/lib/calendar";
import { eventSubtitle } from "@/lib/events";
import { getEventById } from "@/server/events-service";

export const dynamic = "force-dynamic";

const esc = (s: string) => s.replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n");

/** GET /api/events/:id/ics — событие файлом .ics. С ?open=1 браузер открывает его, а не скачивает: iPhone сразу предлагает добавить в календарь. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const tz = req.nextUrl.searchParams.get("tz") ?? "Europe/Prague";
  const lang = req.nextUrl.searchParams.get("lang") === "en" ? "en" : "ru";
  const e = await getEventById(id, tz, lang).catch(() => undefined);
  if (e === undefined) return new Response("Service unavailable", { status: 503 });
  if (!e) return new Response("Not found", { status: 404 });

  const body = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//Aconite//Schedule//${lang.toUpperCase()}`,
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${e.id}@aconite`,
    `DTSTAMP:${calDate(new Date())}`,
    `DTSTART:${calDate(new Date(e.startsAt))}`,
    `DTEND:${calDate(calEnd(e))}`,
    `SUMMARY:${esc(calTitle(e))}`,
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
      "content-disposition": `${req.nextUrl.searchParams.has("open") ? "inline" : "attachment"}; filename="${e.id}.ics"`,
    },
  });
}
