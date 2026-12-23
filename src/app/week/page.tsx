"use client";

import { useApp } from "@/lib/store";
import { cityForTz } from "@/lib/catalog";
import { isOff } from "@/lib/events";
import { addDays, dayKey, formatDayMonth, formatDayShort, offsetLabel } from "@/lib/time";
import { CalendarCounter } from "@/components/calendar";
import { Avatar, Guard, LoadError, Tabs, TzButton } from "@/components/ui";
import { CompactRow, Skeleton } from "@/components/event-rows";
import type { SportEvent } from "@/lib/types";

type Block = { kind: "day"; key: string; events: SportEvent[] } | { kind: "empty"; from: string; to: string };

function Week() {
  const { profile, myEvents, eventsLoading, eventsError, reloadEvents, now, m, lang } = useApp();
  const today = dayKey(now, profile.tz);
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const byDay = new Map(days.map((d) => [d, [] as SportEvent[]]));
  for (const e of myEvents) byDay.get(dayKey(new Date(e.startsAt), profile.tz))?.push(e);

  // Схлопываем подряд идущие пустые дни: «ПН 16 – ВТ 17 · НЕТ СОБЫТИЙ»
  const blocks: Block[] = [];
  for (const d of days) {
    const evs = byDay.get(d)!;
    const last = blocks[blocks.length - 1];
    if (evs.length) blocks.push({ kind: "day", key: d, events: evs });
    else if (last?.kind === "empty") last.to = d;
    else blocks.push({ kind: "empty", from: d, to: d });
  }

  // Перенесённые и отменённые видны в списке с пометкой, но в счётчик не входят
  const planned = days.map((d) => byDay.get(d)!.filter((e) => !isOff(e)).length);
  const total = planned.reduce((a, b) => a + b, 0);
  const [, m1, d1] = days[0].split("-");
  const [, m2, d2] = days[6].split("-");
  const range = `${+d1}–${+d2}.${m2}`;
  const rangeLong = m1 === m2 ? `${+d1}–${formatDayMonth(days[6], lang)}` : `${formatDayMonth(days[0], lang)} – ${formatDayMonth(days[6], lang)}`;

  return (
    <main className="screen">
      <div className="topbar">
        <CalendarCounter
          main={eventsError ? m.common.noData : m.events(total)}
          rest={range}
          states={planned.map((n) => n > 0)}
        />
        <div className="topbar-actions">
          <TzButton />
          <Avatar />
        </div>
      </div>

      <div className="hero">
        <h1 className="h1">{m.week.title}</h1>
        <p className="sub">
          {rangeLong} · {cityForTz(profile.tz, lang)}, {offsetLabel(profile.tz, now)}
        </p>
      </div>

      <Tabs active="week" />

      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {eventsLoading ? (
          <Skeleton n={5} />
        ) : eventsError ? (
          <LoadError onRetry={reloadEvents} />
        ) : (
          blocks.map((b) =>
            b.kind === "day" ? (
              <section key={b.key} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <h2 className={`day-h${b.key === today ? " today" : ""}`}>
                  {formatDayShort(b.key, lang)}
                  {b.key === today ? m.week.todayMark : b.key === days[1] ? m.week.tomorrowMark : ""}
                </h2>
                {b.events.map((e) => (
                  <CompactRow key={e.id} e={e} />
                ))}
              </section>
            ) : (
              <p key={b.from} className="day-empty">
                <span>
                  {formatDayShort(b.from, lang)}
                  {b.to !== b.from && ` – ${formatDayShort(b.to, lang)}`}
                </span>
                <span>{m.week.none}</span>
              </p>
            ),
          )
        )}
      </div>
    </main>
  );
}

export default function Page() {
  return (
    <Guard>
      <Week />
    </Guard>
  );
}
