"use client";

import Link from "next/link";
import { useApp } from "@/lib/store";
import { cityForTz, SPORTS, sportById } from "@/lib/catalog";
import { eventSubtitle, sportTag } from "@/lib/events";
import { addDays, dayKey, formatDayLong, formatDayShort, formatDayWithPreposition, formatTime, offsetLabel, pluralRu } from "@/lib/time";
import { Avatar, Counter, Guard, Tabs, TzButton } from "@/components/ui";
import { EventRow, Skeleton } from "@/components/event-rows";
import { ReminderToggle } from "@/components/next-card";
import { IconBell, IconChevron, SportIcon } from "@/components/icons";

function Tomorrow() {
  const { profile, myEvents, eventsLoading, now } = useApp();
  const key = addDays(dayKey(now, profile.tz), 1);
  const list = myEvents.filter((e) => dayKey(new Date(e.startsAt), profile.tz) === key);
  const main = list.find((e) => e.sport === "f1") ?? list[0];
  const rest = list.filter((e) => e !== main);

  // Дисциплины без событий завтра — подсказка, когда сыграют «мои»
  const quiet = SPORTS.filter((s) => profile.sports.includes(s.id) && s.available && !list.some((e) => e.sport === s.id)).map(
    (s) => {
      const nextE = myEvents.find((e) => e.sport === s.id && dayKey(new Date(e.startsAt), profile.tz) > key);
      const myTeam = nextE?.participants.find((p) => profile.teams.includes(p.id));
      return { s, nextE, who: myTeam?.name ?? (s.id === "f1" ? "Следующая сессия" : "Ближайший матч") };
    },
  );

  return (
    <main className="screen">
      <div className="topbar">
        <Counter
          main={`${list.length} ${pluralRu(list.length, "СОБЫТИЕ", "СОБЫТИЯ", "СОБЫТИЙ")}`}
          rest={formatDayShort(key)}
          total={list.length}
          on={0}
        />
        <div className="topbar-actions">
          <TzButton />
          <Avatar />
        </div>
      </div>

      <div className="hero">
        <h1 className="h1">Завтра</h1>
        <p className="sub">
          {formatDayLong(key)} · {cityForTz(profile.tz)}, {offsetLabel(profile.tz, now)}
        </p>
      </div>

      <Tabs active="tomorrow" />

      {eventsLoading ? (
        <Skeleton n={3} />
      ) : (
        <>
          {main ? (
            <Link href={`/event/${main.id}`} className="card-dark">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span className="kicker" style={{ color: "var(--on-dark)" }}>ГЛАВНОЕ ЗАВТРА</span>
                <span className="tag" style={{ color: "var(--on-dark-2)" }}>{sportTag(main)}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 12 }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
                  <h2 className="h2">{main.title}</h2>
                  <p style={{ margin: 0, fontSize: 14, color: "var(--on-dark)" }}>
                    {main.sport === "f1" ? `Формула 1 · ${main.tournament}` : eventSubtitle(main)}
                  </p>
                </div>
                <span className="num" style={{ fontSize: 56 }}>
                  {formatTime(new Date(main.startsAt), profile.tz)}
                </span>
              </div>
              <ReminderToggle e={main} variant="wide" />
            </Link>
          ) : (
            <div className="empty">
              <b>Завтра без событий</b>
              <span className="sub">По твоему профилю завтра ничего не запланировано.</span>
            </div>
          )}

          {(rest.length > 0 || quiet.length > 0) && (
            <div className="section">
              <span className="label">Ещё завтра</span>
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
                      {sportById(s.id).name}: {s.id === "f1" ? "сессий нет" : "матчей нет"}
                    </span>
                    <span className="row-sub">
                      {nextE
                        ? `${who} ${s.id === "f1" ? "—" : "сыграет"} ${formatDayWithPreposition(dayKey(new Date(nextE.startsAt), profile.tz))}`
                        : "На этой неделе ничего"}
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
                Дайджест на завтра придёт в Telegram в <b>{profile.digest.time.replace(/^0/, "")}</b>
              </span>
            ) : (
              <span>Дайджест выключен</span>
            )}
            <Link href="/profile">{profile.digest.enabled ? "Изменить" : "Включить"}</Link>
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

