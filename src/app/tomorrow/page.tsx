"use client";

import Link from "next/link";
import { useApp } from "@/lib/store";
import { cityForTz, SPORTS } from "@/lib/catalog";
import { eventSubtitle, isOff, sportTag } from "@/lib/events";
import { addDays, dayKey, formatDayLong, formatDayShort, formatDayWithPreposition, formatTime, offsetLabel } from "@/lib/time";
import { CalendarCounter } from "@/components/calendar";
import { EventLink } from "@/components/event-link";
import { Avatar, Guard, LoadError, Tabs, TzButton } from "@/components/ui";
import { EventRow, Skeleton } from "@/components/event-rows";
import { ReminderToggle } from "@/components/next-card";
import { IconBell, IconChevron, SportIcon } from "@/components/icons";

function Tomorrow() {
  const { profile, myEvents, eventsLoading, eventsError, reloadEvents, now, m, lang } = useApp();
  const key = addDays(dayKey(now, profile.tz), 1);
  const all = myEvents.filter((e) => dayKey(new Date(e.startsAt), profile.tz) === key);
  // Что действительно состоится: перенесённые и отменённые видны только строкой с пометкой
  const list = all.filter((e) => !isOff(e));
  const hasToday = myEvents.some((e) => !isOff(e) && dayKey(new Date(e.startsAt), profile.tz) === dayKey(now, profile.tz));
  // Ближайшее завтра — первое по времени (myEvents уже отсортированы по началу)
  const main = list[0];
  const rest = all.filter((e) => e !== main);

  // Дисциплины без событий завтра — подсказка, когда сыграют «мои»
  const quiet = SPORTS.filter((s) => profile.sports.includes(s.id) && s.available && !list.some((e) => e.sport === s.id)).map(
    (s) => {
      const nextE = myEvents.find((e) => !isOff(e) && e.sport === s.id && dayKey(new Date(e.startsAt), profile.tz) > key);
      const myTeam = nextE?.participants.find((p) => profile.teams.includes(p.id));
      return { s, nextE, who: myTeam?.name ?? (s.id === "f1" ? m.tomorrow.nextSession : m.tomorrow.nextMatch) };
    },
  );

  return (
    <main className="screen">
      <div className="topbar">
        <CalendarCounter
          main={eventsError ? m.common.noData : m.events(list.length)}
          rest={formatDayShort(key, lang)}
          states={[hasToday, list.length > 0]}
        />
        <div className="topbar-actions">
          <TzButton />
          <Avatar />
        </div>
      </div>

      <div className="hero">
        <h1 className="h1">{m.tomorrow.title}</h1>
        <p className="sub">
          {formatDayLong(key, lang)} · {cityForTz(profile.tz, lang)}, {offsetLabel(profile.tz, now)}
        </p>
      </div>

      <Tabs active="tomorrow" />

      {eventsLoading ? (
        <Skeleton n={3} />
      ) : eventsError ? (
        <LoadError onRetry={reloadEvents} />
      ) : (
        <>
          {main ? (
            <EventLink id={main.id} className="card-dark">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span className="kicker" style={{ color: "var(--on-dark)" }}>{m.tomorrow.main}</span>
                <span className="tag" style={{ color: "var(--on-dark-2)" }}>{sportTag(main, lang)}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 12 }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
                  <h2 className="h2">{main.title}</h2>
                  <p style={{ margin: 0, fontSize: 14, color: "var(--on-dark)" }}>
                    {main.sport === "f1" ? `${m.common.f1} · ${main.tournament}` : eventSubtitle(main)}
                  </p>
                </div>
                <span className="num" style={{ fontSize: 56 }}>
                  {formatTime(new Date(main.startsAt), profile.tz)}
                </span>
              </div>
              <ReminderToggle e={main} variant="wide" />
            </EventLink>
          ) : (
            <div className="empty">
              <b>{m.tomorrow.empty}</b>
              <span className="sub">{m.tomorrow.emptySub}</span>
            </div>
          )}

          {(rest.length > 0 || quiet.length > 0) && (
            <div className="section">
              <span className="label">{m.tomorrow.more}</span>
              {rest.map((e) => (
                <EventRow key={e.id} e={e} />
              ))}
              {quiet.map(({ s, nextE, who }) => (
                <Link key={s.id} href="/week" className="row dashed">
                  <span className="sport-badge" style={{ width: 34, height: 34, background: "var(--muted-2)" }}>
                    <SportIcon sport={s.id} size={18} />
                  </span>
                  <span className="row-main">
                    <span className="row-title">
                      {m.sports[s.id].name}: {s.id === "f1" ? m.tomorrow.noSessions : m.tomorrow.noMatches}
                    </span>
                    <span className="row-sub">
                      {nextE
                        ? m.tomorrow.plays(who, formatDayWithPreposition(dayKey(new Date(nextE.startsAt), profile.tz), lang), s.id === "f1")
                        : m.tomorrow.nothingWeek}
                    </span>
                  </span>
                  <span className="muted"><IconChevron /></span>
                </Link>
              ))}
            </div>
          )}

          <div className="note-card">
            <span className="muted"><IconBell size={18} /></span>
            {profile.digest.enabled ? (
              <span>
                {m.tomorrow.digestAt} <b>{profile.digest.time.replace(/^0/, "")}</b>
              </span>
            ) : (
              <span>{m.tomorrow.digestOff}</span>
            )}
            <Link href="/profile">{profile.digest.enabled ? m.tomorrow.change : m.tomorrow.enable}</Link>
          </div>
        </>
      )}
    </main>
  );
}

export default function Page() {
  return (
    <Guard>
      <Tomorrow />
    </Guard>
  );
}

