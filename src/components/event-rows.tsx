"use client";

import { useApp } from "@/lib/store";
import { eventStatus, eventSubtitle, isOff, sportTag } from "@/lib/events";
import { formatTime } from "@/lib/time";
import { f1Summary, scoreText } from "@/lib/results";
import type { ReminderLead, SportEvent } from "@/lib/types";
import { Logos } from "./ui";
import { SportIcon } from "./icons";
import { EventLink } from "./event-link";

export function useReminder(e: SportEvent): ReminderLead | null {
  const { profile } = useApp();
  if (e.id in profile.eventReminders) return profile.eventReminders[e.id];
  return profile.reminders.enabled ? profile.reminders.lead : null;
}

/** Строка списка «Ещё сегодня / Ещё завтра» */
export function EventRow({ e }: { e: SportEvent }) {
  const { profile, now, m, lang } = useApp();
  const status = eventStatus(e, now);
  const finished = status === "finished";
  const off = isOff(e);
  // «Показывать счёт» выключен — ни счёта, ни победителя (без спойлеров)
  const hide = !profile.showScores;
  const score = hide ? undefined : scoreText(e, m);
  // Завершённая сессия F1 с протоколом — победитель или поул вместо «завершено»
  const f1 = finished && !hide ? f1Summary(e, m, lang) : undefined;
  const sub = finished ? `${e.sport === "f1" ? m.common.f1 : e.tournament} · ${f1 ?? m.common.finished}` : eventSubtitle(e);
  return (
    <EventLink id={e.id} className={`row${finished ? " finished" : off ? " off" : ""}`}>
      <span className="time">{formatTime(new Date(e.startsAt), profile.tz)}</span>
      {e.participants.length > 0 && <Logos items={e.participants} />}
      <div className="row-main">
        <span className="row-title">{e.title}</span>
        <span className="row-sub">
          {off && <><span className="off-mark">{m.event.status[status]}</span> · </>}
          {e.sport === "f1" && !finished ? `${m.common.f1} · ${e.tournament}` : sub}
        </span>
      </div>
      {status === "live" && <span className="dot" aria-label={m.common.live} />}
      {score ? (
        <span className="score">{score.split(" ")[0]}</span>
      ) : (
        <span className={`tag${finished ? " dim" : ""}`}>{sportTag(e, lang)}</span>
      )}
    </EventLink>
  );
}

/** Компактная строка недели */
export function CompactRow({ e }: { e: SportEvent }) {
  const { profile, now, m, lang } = useApp();
  const status = eventStatus(e, now);
  const off = isOff(e);
  const score = profile.showScores ? scoreText(e, m)?.split(" ")[0] : undefined;
  return (
    <EventLink id={e.id} className={`crow${status === "finished" ? " finished" : off ? " off" : ""}`}>
      <span className="time">{formatTime(new Date(e.startsAt), profile.tz)}</span>
      <span className="icon-slot">
        {e.participants.length ? (
          <Logos items={e.participants} size={24} />
        ) : (
          <span className="sport-badge"><SportIcon sport={e.sport} size={16} /></span>
        )}
      </span>
      <span className="title">{e.sport === "f1" ? `${e.title} · ${e.shortName ?? e.tournament}` : e.title}</span>
      {status === "live" && <span className="dot" aria-label={m.common.live} />}
      {off ? (
        <span className="off-mark">{m.event.status[status]}</span>
      ) : score ? (
        <span className="mini-score">{score}</span>
      ) : (
        <span className="mini-tag">{sportTag(e, lang)}</span>
      )}
    </EventLink>
  );
}

export function Skeleton({ n = 3 }: { n?: number }) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="skeleton" />
      ))}
    </>
  );
}
