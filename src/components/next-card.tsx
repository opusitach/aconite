"use client";

import Link from "next/link";
import { useApp } from "@/lib/store";
import { eventSubtitle } from "@/lib/events";
import { formatDuration, formatTime } from "@/lib/time";
import { haptic } from "@/lib/telegram";
import type { SportEvent } from "@/lib/types";
import { IconBell, IconBellOff } from "./icons";
import { Logo } from "./ui";
import { useReminder } from "./event-rows";

export function ReminderToggle({ e, variant }: { e: SportEvent; variant: "icon" | "wide" }) {
  const { update, profile } = useApp();
  const lead = useReminder(e);
  const on = lead !== null;
  const toggle = (ev: React.MouseEvent) => {
    ev.preventDefault();
    ev.stopPropagation();
    haptic("light");
    update((p) => ({
      eventReminders: { ...p.eventReminders, [e.id]: on ? null : p.reminders.lead },
    }));
  };
  const leadLabel = { "15m": "ЗА 15 МИН", "1h": "ЗА 1 Ч", "3h": "ЗА 3 Ч", morning: "УТРОМ" }[
    lead ?? profile.reminders.lead
  ];
  if (variant === "icon")
    return (
      <button
        type="button"
        className="btn-white-outline"
        aria-pressed={on}
        aria-label={on ? "Напоминание включено" : "Напоминание выключено"}
        onClick={toggle}
      >
        {on ? <IconBell /> : <IconBellOff />}
      </button>
    );
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={toggle}
      style={{
        height: 44,
        borderRadius: 12,
        border: on ? "none" : "1.5px solid #5f5c57",
        background: on ? "var(--accent)" : "transparent",
        color: "#fff",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        fontFamily: "var(--f-head)",
        fontWeight: 500,
        fontSize: 14,
        letterSpacing: ".08em",
      }}
    >
      {on ? <IconBell /> : <IconBellOff />}
      {on ? `НАПОМНЮ ${leadLabel}` : "НАПОМНИТЬ"}
    </button>
  );
}

/** Красная карточка «Далее» */
export function NextCard({ e }: { e: SportEvent }) {
  const { profile, now } = useApp();
  const start = new Date(e.startsAt);
  return (
    <Link href={`/event/${e.id}`} className="card-accent">
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 6 }}>
        <span className="kicker sm">ДАЛЕЕ · ЧЕРЕЗ {formatDuration(start.getTime() - now.getTime())}</span>
        <h2
          style={{
            margin: 0,
            display: "flex",
            flexDirection: "column",
            gap: 8,
            fontFamily: "var(--f-head)",
            fontWeight: 600,
            fontSize: 24,
            lineHeight: 1.05,
          }}
        >
          {e.participants.length ? (
            e.participants.map((p) => (
              <span key={p.id} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <Logo p={p} />
                {p.name}
              </span>
            ))
          ) : (
            <span style={{ fontSize: 30 }}>{e.title}</span>
          )}
        </h2>
        <span style={{ fontSize: 14 }}>
          {e.sport === "football" ? "Футбол" : e.sport === "f1" ? "Формула 1" : e.sport === "cs2" ? "CS2" : "Баскетбол"} ·{" "}
          {eventSubtitle(e)}
        </span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
        <span className="num" style={{ fontSize: 60 }}>
          {formatTime(start, profile.tz)}
        </span>
        <ReminderToggle e={e} variant="icon" />
      </div>
    </Link>
  );
}
