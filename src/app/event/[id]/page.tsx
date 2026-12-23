"use client";

import { useLayoutEffect, useState } from "react";
import { f1DriverByResult, f1TeamByResult, isF1Pick, isPickedRow } from "@/lib/f1-grid";
import { f1DriverName, f1Status, scoreText } from "@/lib/results";
import type { F1Result } from "@/lib/types";
import { useParams } from "next/navigation";
import { useApp } from "@/lib/store";
import { cityForTz, REMINDER_LEADS } from "@/lib/catalog";
import { googleCalendarUrl, isApplePhone } from "@/lib/calendar";
import { loadEvent, loadedEvent } from "@/lib/event-load";
import { eventDay, eventStatus, eventSubtitle, isOff } from "@/lib/events";
import { formatDayLong, formatDuration, formatTime, offsetLabel } from "@/lib/time";
import { getWebApp, haptic } from "@/lib/telegram";
import { EventHero, useCloseEvent } from "@/components/event-link";
import { BackButton, Guard, LoadError, Logo } from "@/components/ui";
import { useReminder } from "@/components/event-rows";
import { IconCalendar } from "@/components/icons";
import type { SportEvent } from "@/lib/types";

function EventView({ e }: { e: SportEvent }) {
  const { profile, update, now, m, lang } = useApp();
  const lead = useReminder(e);
  const close = useCloseEvent(e.id);
  const start = new Date(e.startsAt);
  const status = eventStatus(e, now);
  // Перенесено или отменено: прежнее время зачёркнуто, начало и календарь не предлагаем
  const off = isOff(e);
  // Назначена только дата: ни времени, ни обратного отсчёта, ни кнопки календаря
  const tbd = !!e.timeTbd && status === "scheduled";
  const time = tbd ? "—" : formatTime(start, profile.tz);
  const sportName = m.sports[e.sport].name;
  // «Показывать счёт» выключен — результат скрыт, пока не нажмёшь «Показать»
  const [revealed, setRevealed] = useState(false);
  const hidden = !profile.showScores && !revealed && !!e.result;
  const score = hidden ? undefined : scoreText(e, m);
  // Выбранные пилоты и команды F1 — сессия общая для всех, поэтому показываем их отдельной строкой
  const f1Mine = profile.teams.filter(isF1Pick).map((id) => profile.teamCache[id]?.name).filter(Boolean);
  const countdown =
    tbd ? "" : status === "scheduled" ? m.event.in(formatDuration(start.getTime() - now.getTime(), lang)) : status === "live" ? m.event.onAir : m.event.status[status].toUpperCase();

  const setLead = (id: (typeof REMINDER_LEADS)[number]["id"]) => {
    haptic();
    update((p) => ({ eventReminders: { ...p.eventReminders, [e.id]: lead === id ? null : id } }));
  };

  const icsUrl = () => `${location.origin}/api/events/${e.id}/ics?tz=${encodeURIComponent(profile.tz)}&lang=${lang}`;

  // Сразу открываем календарь: iPhone — событие в браузере, остальные — заполненное событие в Google Календаре.
  const addToCalendar = () => {
    haptic();
    const wa = getWebApp();
    const apple = isApplePhone(wa?.platform);
    const url = apple ? `${icsUrl()}&open=1` : googleCalendarUrl(e);
    // Браузер не указываем: иначе Android откроет его, даже если ссылку умеет открывать приложение Календарь
    if (wa) wa.openLink(url);
    else if (apple) window.location.href = url;
    else window.open(url, "_blank", "noopener");
  };

  // Для остальных календарей (Samsung, Outlook) — файл
  const downloadIcs = () => {
    const url = icsUrl();
    const wa = getWebApp();
    if (wa?.downloadFile && wa.isVersionAtLeast("8.0")) wa.downloadFile({ url, file_name: `${e.id}.ics` });
    else if (wa) wa.openLink(url);
    else window.location.href = url;
  };

  return (
    <main className="screen event">
      <div className="topbar">
        <BackButton onBack={close} />
        <span className="label">
          {sportName} · {eventSubtitle(e)}
        </span>
      </div>

      <EventHero id={e.id}>
        <div className="event-hero" data-event-hero>
          {e.participants.length === 2 ? (
            <h1 className="match">
              <div className="side">
                <Logo p={e.participants[0]} />
                <span className="side-name">{e.participants[0].name}</span>
              </div>
              <span style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, paddingTop: 6 }}>
                {/* Есть счёт — он вместо времени начала */}
                <span className={`num${off ? " off-time" : ""}`} style={{ fontSize: 60 }}>{score ? score.split(" ")[0] : time}</span>
                {score?.includes(" ") && <span className="kicker" style={{ fontSize: 11 }}>{score.slice(score.indexOf(" ") + 1)}</span>}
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
              <span className={`num${off ? " off-time" : ""}`} style={{ fontSize: 60 }}>{time}</span>
            </h1>
          )}
          <p className="event-date">
            {formatDayLong(eventDay(e, profile.tz), lang)} · {tbd ? m.event.timeTbd : status === "postponed" ? m.event.noNewDate : m.event.status[status]}
          </p>
        </div>
      </EventHero>

      {hidden && (
        <button type="button" className="btn-outline" onClick={() => { haptic(); setRevealed(true); }}>
          {e.result?.kind === "f1" ? m.event.revealF1 : m.event.reveal}
        </button>
      )}
      {!hidden && e.result?.kind === "f1" && <F1Results result={e.result} />}

      <div className="list">
        <div className="kv"><span>{m.event.tournament}</span><span>{eventSubtitle(e)}</span></div>
        {!off && !tbd && (
          <div className="kv">
            <span>{m.event.startYou}</span>
            <span>{formatTime(start, profile.tz)} · {cityForTz(profile.tz, lang)}, {offsetLabel(profile.tz, start)}</span>
          </div>
        )}
        {!off && !tbd && e.venue.city && e.venue.tz !== profile.tz && (
          <div className="kv">
            <span>{m.event.local}</span>
            <span>{formatTime(start, e.venue.tz)} · {e.venue.city}, {offsetLabel(e.venue.tz, start)}</span>
          </div>
        )}
        {e.participants.length > 0 && (
          <div className="kv"><span>{m.event.participants}</span><span>{e.participants.map((p) => p.name).join(", ")}</span></div>
        )}
        {e.sport === "f1" && f1Mine.length > 0 && (
          <div className="kv"><span>{m.event.yourF1}</span><span>{f1Mine.join(", ")}</span></div>
        )}
        <div className="kv"><span>{m.event.source}</span><span>{e.source}</span></div>
      </div>

      {status === "scheduled" && (
        <div className="section">
          <span className="label">{m.event.remindTg}</span>
          <div className="chips">
            {REMINDER_LEADS.map((r) => (
              <button key={r.id} type="button" className="chip" aria-pressed={lead === r.id} onClick={() => setLead(r.id)}>
                {r.id === "morning" && e.participants.length === 0 ? m.morningRace : m.leadLabel[r.id]}
              </button>
            ))}
          </div>
        </div>
      )}

      {!off && !tbd && (
        <div className="bottom">
          <button type="button" className="btn-outline" onClick={addToCalendar}>
            <IconCalendar /> {m.event.addCal}
          </button>
          <button type="button" className="btn-text" onClick={downloadIcs}>{m.event.ics}</button>
        </div>
      )}
    </main>
  );
}

function EventPage() {
  const { id } = useParams<{ id: string }>();
  const close = useCloseEvent(id);
  const { events, eventsLoading, reloadEvents, m, lang } = useApp();
  const listed = events.find((x) => x.id === id);
  // Событие вне окна расписания (дальний матч, гонка недельной давности) — берём по id. null — такого нет, "error" — не загрузилось
  const [fetched, setFetched] = useState<{ id: string; lang: string; e: SportEvent | null | "error" } | null>(() => {
    const e = loadedEvent(id, lang);
    return e ? { id, lang, e } : null;
  });
  const need = !eventsLoading && !listed;
  const have = fetched?.id === id && fetched.lang === lang;
  // Layout: обычный эффект React выполнил бы только после анимации открытия
  useLayoutEffect(() => {
    if (!need || have) return;
    let alive = true;
    loadEvent(id, lang).promise.then(
      (e) => alive && setFetched({ id, lang, e }),
      () => alive && setFetched({ id, lang, e: "error" }),
    );
    return () => {
      alive = false;
    };
  }, [need, have, id, lang]);
  const retry = () => {
    setFetched(null);
    reloadEvents();
  };
  const e = listed ?? (have ? fetched.e : undefined);
  if (eventsLoading || (need && e === undefined))
    return (
      <main className="screen">
        <div className="topbar"><BackButton onBack={close} /></div>
        {/* Без EventHero: событие придёт посреди анимации, и карточка, растущая в заготовку, дёрнулась бы */}
        <div className="skeleton" data-event-hero style={{ height: 220 }} />
      </main>
    );
  if (e === "error")
    return (
      <main className="screen">
        <div className="topbar"><BackButton href="/" /></div>
        <LoadError onRetry={retry} />
      </main>
    );
  if (!e)
    return (
      <main className="screen">
        <div className="topbar"><BackButton href="/" /></div>
        <div className="empty"><b>{m.event.notFound}</b><span className="sub">{m.event.notFoundSub}</span></div>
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

/** Протокол сессии F1: первые 10 и твои пилоты (подсвечены), остальные — по кнопке */
function F1Results({ result }: { result: F1Result }) {
  const { profile, m, lang } = useApp();
  const [all, setAll] = useState(false);
  const rows = [...result.rows].sort((a, b) => a.pos - b.pos);
  const shown = all ? rows : rows.filter((r) => r.pos <= 10 || isPickedRow(profile.teams, r.driver, r.team));
  return (
    <div className="section">
      <span className="label">{m.event.results}</span>
      <div className="list">
        {shown.map((r) => {
          const d = f1DriverByResult(r.driver, lang);
          const team = f1TeamByResult(r.team, lang);
          const mine = isPickedRow(profile.teams, r.driver, r.team);
          return (
            <div key={r.driver} className={`f1-row${mine ? " mine" : ""}`}>
              <span className="f1-pos">{r.status ? "—" : r.pos}</span>
              <Logo p={d ?? { short: r.code, color: team?.color, textColor: team?.textColor }} size={32} />
              <span className="main">
                <b>{f1DriverName(r.driver, r.name, lang)}</b>
                <small>{team?.name ?? r.team}</small>
              </span>
              <span className="f1-time">
                <span>{r.status ? f1Status(r.status, lang) : r.time ? f1Status(r.time, lang) : ""}</span>
                {r.points ? <small>{m.event.pts(r.points)}</small> : null}
              </span>
            </div>
          );
        })}
        {rows.length > shown.length || all ? (
          <button type="button" className="f1-more" onClick={() => setAll(!all)}>
            {all ? m.event.showLess : m.event.showAll(rows.length)}
          </button>
        ) : null}
      </div>
    </div>
  );
}
