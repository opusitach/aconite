"use client";

import { useParams } from "next/navigation";
import { useApp } from "@/lib/store";
import { cityForTz, REMINDER_LEADS, sportById } from "@/lib/catalog";
import { eventStatus, eventSubtitle } from "@/lib/events";
import { dayKey, formatDayLong, formatDuration, formatTime, offsetLabel } from "@/lib/time";
import { getWebApp, haptic } from "@/lib/telegram";
import { BackButton, Guard, Logo } from "@/components/ui";
import { useReminder } from "@/components/event-rows";
import { IconCalendar } from "@/components/icons";
import type { SportEvent } from "@/lib/types";

const STATUS: Record<string, string> = {
  scheduled: "по расписанию",
  live: "идёт сейчас",
  finished: "завершено",
  postponed: "перенесено",
  cancelled: "отменено",
};

function EventView({ e }: { e: SportEvent }) {
  const { profile, update, now } = useApp();
  const lead = useReminder(e);
  const start = new Date(e.startsAt);
  const status = eventStatus(e, now);
  const sport = sportById(e.sport);
  const countdown =
    status === "scheduled" ? `ЧЕРЕЗ ${formatDuration(start.getTime() - now.getTime())}` : status === "live" ? "В ЭФИРЕ" : "ЗАВЕРШЕНО";

  const setLead = (id: (typeof REMINDER_LEADS)[number]["id"]) => {
    haptic();
    update((p) => ({ eventReminders: { ...p.eventReminders, [e.id]: lead === id ? null : id } }));
  };

  const downloadIcs = () => {
    const url = `${location.origin}/api/events/${e.id}/ics?tz=${encodeURIComponent(profile.tz)}`;
    const wa = getWebApp();
    if (wa?.downloadFile && wa.isVersionAtLeast("8.0")) wa.downloadFile({ url, file_name: `${e.id}.ics` });
    else if (wa) wa.openLink(url);
    else window.location.href = url;
  };

  return (
    <main className="screen">
      <div className="topbar">
        <BackButton />
        <span className="label">
          {sport.name} · {eventSubtitle(e)}
        </span>
      </div>

      <div style={{ background: "var(--accent)", color: "#fff", borderRadius: 22, padding: 18, display: "flex", flexDirection: "column", gap: 14 }}>
        {e.participants.length === 2 ? (
          <h1 className="match">
            <div className="side">
              <Logo p={e.participants[0]} />
              <span className="side-name">{e.participants[0].name}</span>
            </div>
            <span style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, paddingTop: 6 }}>
              <span className="num" style={{ fontSize: 60 }}>{formatTime(start, profile.tz)}</span>
              <span className="kicker" style={{ fontSize: 11 }}>{countdown}</span>
            </span>
            <div className="side">
              <Logo p={e.participants[1]} />
              <span className="side-name">{e.participants[1].name}</span>
            </div>
          </h1>
        ) : (
          <h1 className="match" style={{ justifyContent: "space-between", alignItems: "flex-end" }}>
            <span style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span className="kicker" style={{ fontSize: 11 }}>{countdown}</span>
              <span className="h2">{e.title}</span>
            </span>
            <span className="num" style={{ fontSize: 60 }}>{formatTime(start, profile.tz)}</span>
          </h1>
        )}
        <p className="event-date">
          {formatDayLong(dayKey(start, profile.tz))} · {STATUS[status]}
        </p>
      </div>

      <div className="list">
        <div className="kv"><span>Турнир</span><span>{eventSubtitle(e)}</span></div>
        <div className="kv">
          <span>Начало у тебя</span>
          <span>{formatTime(start, profile.tz)} · {cityForTz(profile.tz)}, {offsetLabel(profile.tz, start)}</span>
        </div>
        {e.venue.city && e.venue.tz !== profile.tz && (
          <div className="kv">
            <span>Местное время</span>
            <span>{formatTime(start, e.venue.tz)} · {e.venue.city}, {offsetLabel(e.venue.tz, start)}</span>
          </div>
        )}
        {e.participants.length > 0 && (
          <div className="kv"><span>Участники</span><span>{e.participants.map((p) => p.name).join(", ")}</span></div>
        )}
        <div className="kv"><span>Источник</span><span>{e.source}</span></div>
      </div>

      {status === "scheduled" && (
        <div className="section">
          <span className="label">Напомнить в Telegram</span>
          <div className="chips">
            {REMINDER_LEADS.map((r) => (
              <button key={r.id} type="button" className="chip" aria-pressed={lead === r.id} onClick={() => setLead(r.id)}>
                {r.id === "morning" && e.participants.length === 0 ? "Утром в день гонки" : r.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="bottom">
        <button type="button" className="btn-outline" onClick={downloadIcs}>
          <IconCalendar /> ДОБАВИТЬ В КАЛЕНДАРЬ · .ICS
        </button>
      </div>
    </main>
  );
}

function EventPage() {
  const { id } = useParams<{ id: string }>();
  const { events, eventsLoading } = useApp();
  const e = events.find((x) => x.id === id);
  if (eventsLoading) return <main className="screen"><div className="skeleton" style={{ height: 220 }} /></main>;
  if (!e)
    return (
      <main className="screen">
        <div className="topbar"><BackButton href="/" /></div>
        <div className="empty"><b>Событие не найдено</b><span className="sub">Возможно, его перенесли или удалили.</span></div>
      </main>
    );
  return <EventView e={e} />;
}

export default function Page() {
  return (
    <Guard>
      <EventPage />
    </Guard>
  );
}
