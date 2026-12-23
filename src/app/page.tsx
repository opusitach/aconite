"use client";

import Link from "next/link";
import { useApp } from "@/lib/store";
import { eventStatus, isOff } from "@/lib/events";
import { cityForTz } from "@/lib/catalog";
import { dayKey, formatDayLong, formatTime, offsetLabel, formatDayWithPreposition } from "@/lib/time";
import { CalendarCounter } from "@/components/calendar";
import { EventLink } from "@/components/event-link";
import { Avatar, Guard, LoadError, Tabs, TzButton } from "@/components/ui";
import { EventRow, Skeleton } from "@/components/event-rows";
import { NextCard } from "@/components/next-card";
import type { SportEvent } from "@/lib/types";

function LiveCard({ e }: { e: SportEvent }) {
  const { profile, now, m } = useApp();
  const start = new Date(e.startsAt);
  const elapsed = Math.max(0, now.getTime() - start.getTime());
  const elapsedMin = Math.round(elapsed / 60000);
  const segs = e.segments ?? [];
  const segIdx = segs.length ? Math.min(Math.floor(elapsed / ((e.durationMin * 60000) / segs.length)), segs.length - 1) : -1;
  return (
    <EventLink id={e.id} className="card-dark">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span className="kicker">
          <span className="live-dot" aria-hidden="true" />{m.today.onAir}
        </span>
        <span className="num" style={{ fontSize: 22, fontWeight: 500, color: "var(--on-dark-2)" }}>
          {formatTime(start, profile.tz)}
        </span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <h2 className="h2">{e.title}</h2>
        <p style={{ margin: 0, fontSize: 14, color: "var(--on-dark)" }}>
          {e.sport === "f1" ? `${m.common.f1} · ${e.shortName ?? e.tournament}` : e.tournament} · {m.today.running(elapsedMin)}
        </p>
      </div>
      {segs.length > 0 && (
        <div className="segments">
          {segs.map((s, i) => (
            <span key={s} className={`segment${i === segIdx ? " on" : i < segIdx ? " done" : ""}`}>
              {i === segIdx ? `${s} · ${m.today.segRunning}` : s}
            </span>
          ))}
        </div>
      )}
    </EventLink>
  );
}

function Today() {
  const { profile, myEvents, eventsLoading, eventsError, reloadEvents, now, m, lang } = useApp();
  const today = dayKey(now, profile.tz);
  const todays = myEvents.filter((e) => dayKey(new Date(e.startsAt), profile.tz) === today);
  // Перенесённые и отменённые видны в списке с пометкой, но в счётчик «событие 02/05» не входят
  const planned = todays.filter((e) => !isOff(e));

  const live = todays.find((e) => eventStatus(e, now) === "live");
  const next = todays.find((e) => eventStatus(e, now) === "scheduled");
  const rest = todays
    .filter((e) => e !== live && e !== next)
    .sort((a, b) => {
      const fa = eventStatus(a, now) === "finished" ? 1 : 0;
      const fb = eventStatus(b, now) === "finished" ? 1 : 0;
      return fa - fb || a.startsAt.localeCompare(b.startsAt);
    });

  const current = live ?? next;
  const idx = current ? planned.indexOf(current) + 1 : planned.length;
  const upcoming = myEvents.find((e) => !isOff(e) && new Date(e.startsAt) > now && dayKey(new Date(e.startsAt), profile.tz) !== today);

  return (
    <main className="screen">
      <div className="grid-deco" aria-hidden="true" />
      <div className="topbar">
        <CalendarCounter
          main={eventsError ? m.common.noData : planned.length ? m.today.event(idx) : m.today.none}
          rest={planned.length ? `/${String(planned.length).padStart(2, "0")}` : undefined}
          states={[planned.length > 0]}
        />
        <div className="topbar-actions">
          <TzButton />
          <Avatar />
        </div>
      </div>

      <div className="hero">
        <h1 className="h1">{m.today.title}</h1>
        <p className="sub">
          {formatDayLong(today, lang)} · {cityForTz(profile.tz, lang)}, {offsetLabel(profile.tz, now)}
        </p>
      </div>

      <Tabs active="today" />

      {eventsLoading ? (
        <Skeleton n={3} />
      ) : eventsError ? (
        <LoadError onRetry={reloadEvents} />
      ) : (
        <>
          {planned.length === 0 && (
            <div className="empty">
              <b>{m.today.quiet}</b>
              <span className="sub">
                {upcoming
                  ? m.today.nextEvent(upcoming.title, formatDayWithPreposition(dayKey(new Date(upcoming.startsAt), profile.tz), lang), formatTime(new Date(upcoming.startsAt), profile.tz))
                  : m.today.nothing}
              </span>
              <Link href={upcoming ? "/week" : "/profile"} style={{ color: "var(--accent)", fontWeight: 600, fontSize: 14 }}>
                {upcoming ? m.today.openWeek : m.today.toProfile}
              </Link>
            </div>
          )}
          {live && <LiveCard e={live} />}
          {next && <NextCard e={next} />}
          {rest.length > 0 && (
            <div className="section">
              <span className="label">{m.today.more}</span>
              {rest.map((e) => (
                <EventRow key={e.id} e={e} />
              ))}
            </div>
          )}
        </>
      )}
    </main>
  );
}

export default function Page() {
  return (
    <Guard>
      <Today />
    </Guard>
  );
}
