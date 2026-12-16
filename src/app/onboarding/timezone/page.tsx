"use client";

import { useMemo, useState } from "react";
import { useApp } from "@/lib/store";
import { cityForTz, TIMEZONES } from "@/lib/catalog";
import { detectTimezone, formatTime, offsetLabel } from "@/lib/time";
import { allTimezones, searchTimezones, type TzEntry } from "@/lib/timezones";
import { haptic } from "@/lib/telegram";
import { StepFooter, StepHeader, WhenReady } from "@/components/onboarding";
import { IconSearch, IconSun } from "@/components/icons";

function TimezoneStep() {
  const { profile, update, now, m, lang } = useApp();
  const [q, setQ] = useState("");
  const [showAll, setShowAll] = useState(false);
  const detected = useMemo(() => detectTimezone(), []);
  const query = q.trim();
  const total = useMemo(() => allTimezones(undefined, lang).length, [lang]);

  /** Популярные пояса (без поиска): выбранный вручную всегда виден */
  const popular = useMemo(() => {
    let list = TIMEZONES.filter((t) => t.tz !== detected).slice(0, 5);
    if (!profile.tzAuto && profile.tz !== detected && !list.some((t) => t.tz === profile.tz))
      list = [{ tz: profile.tz, city: cityForTz(profile.tz) }, ...list.slice(0, 4)];
    return list.map((t) => ({ tz: t.tz, city: cityForTz(t.tz, lang), region: "" }));
  }, [detected, profile.tz, profile.tzAuto, lang]);

  const found = useMemo(() => (query ? searchTimezones(query, now, lang).slice(0, 60) : []), [query, now, lang]);

  /** Полный список, сгруппированный по смещению от UTC */
  const groups = useMemo(() => {
    if (!showAll || query) return [];
    const map = new Map<number, TzEntry[]>();
    for (const t of allTimezones(now, lang)) map.set(t.offset, [...(map.get(t.offset) ?? []), t]);
    return [...map.entries()];
  }, [showAll, query, now, lang]);

  const row = (t: { tz: string; city: string; region: string }, withOffset = true) => (
    <label key={t.tz} className="list-row" style={{ paddingRight: 14 }}>
      <input type="radio" name="tz" className="radio" checked={profile.tz === t.tz} onChange={() => pick(t.tz, false)} />
      <span className="main">
        <b>{t.city}</b>
        <small>{t.region && t.region !== t.city ? `${t.region} · ${t.tz}` : t.tz}</small>
      </span>
      {withOffset && <span className="tz-off">{offsetLabel(t.tz, now)}</span>}
    </label>
  );

  const pick = (tz: string, auto: boolean) => {
    haptic();
    update({ tz, tzAuto: auto });
  };

  return (
    <main className="screen">
      <StepHeader step={1} />
      <div className="hero">
        <h1 className="h1 sm">{m.onboarding.tzTitle}</h1>
        <p className="sub">{m.onboarding.tzSub}</p>
      </div>

      <label className="tz-auto">
        <input
          type="radio"
          name="tz"
          className="radio"
          checked={profile.tz === detected}
          onChange={() => pick(detected, true)}
        />
        <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
          <span className="kicker" style={{ fontSize: 11, letterSpacing: ".14em", color: "var(--on-dark-2)" }}>
            {m.onboarding.tzDetected}
          </span>
          <span className="big">{detected}</span>
          <span style={{ fontSize: 14, color: "var(--on-dark)" }}>
            {offsetLabel(detected, now)} · {m.onboarding.tzNow(formatTime(now, detected))}
          </span>
        </span>
      </label>

      <div className="section">
        <label htmlFor="tz-search" className="label">{m.onboarding.tzManual}</label>
        <div className="search">
          <IconSearch />
          <input
            id="tz-search"
            type="search"
            placeholder={m.onboarding.tzSearch}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        {query ? (
          found.length > 0 ? (
            <div className="list">{found.map((t) => row(t))}</div>
          ) : (
            <p className="note">{m.onboarding.tzNotFound}</p>
          )
        ) : (
          <>
            <div className="list">{popular.map((t) => row(t))}</div>
            <button type="button" className="chip" style={{ alignSelf: "flex-start" }} onClick={() => setShowAll((v) => !v)}>
              {showAll ? m.onboarding.tzHide : m.onboarding.tzAll(total)}
            </button>
            {groups.map(([offset, list]) => (
              <div key={offset} className="section">
                <span className="label">{offsetLabel(list[0].tz, now)}</span>
                <div className="list">{list.map((t) => row(t, false))}</div>
              </div>
            ))}
          </>
        )}
      </div>

      <p className="note">
        <IconSun size={16} />
        {m.onboarding.tzDst}
      </p>

      <StepFooter step={1} />
    </main>
  );
}

export default function Page() {
  return (
    <WhenReady>
      <TimezoneStep />
    </WhenReady>
  );
}
