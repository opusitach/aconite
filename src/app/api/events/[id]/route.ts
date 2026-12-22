import { NextResponse, type NextRequest } from "next/server";
import { getEventById } from "@/server/events-service";

export const dynamic = "force-dynamic";

/** GET /api/events/:id?lang=en — одно событие, в том числе вне окна /api/events (старые результаты). Нет такого — 404, база недоступна — 503 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sp = req.nextUrl.searchParams;
  const lang = sp.get("lang") === "en" ? "en" : "ru";
  try {
    const e = await getEventById(id, sp.get("tz") ?? "UTC", lang);
    return e ? NextResponse.json({ event: e }) : NextResponse.json({ event: null }, { status: 404 });
  } catch {
    return NextResponse.json({ event: null }, { status: 503 });
  }
}
