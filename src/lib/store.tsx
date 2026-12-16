"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Profile, SportEvent } from "./types";
import { detectTimezone } from "./time";
import { getWebApp, type TelegramUser } from "./telegram";
import { matchesProfile } from "./events";
import { isAvailable } from "./catalog";

const STORAGE_KEY = "aconite.profile.v1";

/** Профиль по умолчанию: футбол, F1 и CS2 без выбранных команд (показываются все матчи дисциплины). */
export function defaultProfile(): Profile {
  return {
    onboarded: false,
    tz: detectTimezone(),
    tzAuto: true,
    sports: ["football", "f1", "cs2"],
    teams: [],
    teamCache: {},
    f1All: true,
    digest: { enabled: true, time: "09:00" },
    reminders: { enabled: true, lead: "1h" },
    weekendAnnounce: false,
    eventReminders: {},
  };
}

interface Ctx {
  ready: boolean;
  profile: Profile;
  update: (patch: Partial<Profile> | ((p: Profile) => Partial<Profile>)) => void;
  reset: () => void;
  user?: TelegramUser;
  inTelegram: boolean;
  events: SportEvent[];
  eventsLoading: boolean;
  /** События, отфильтрованные по профилю */
  myEvents: SportEvent[];
  now: Date;
}

const AppContext = createContext<Ctx | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [profile, setProfile] = useState<Profile>(() => defaultProfile());
  const [user, setUser] = useState<TelegramUser>();
  const [inTelegram, setInTelegram] = useState(false);
  const [events, setEvents] = useState<SportEvent[]>([]);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [now, setNow] = useState(() => new Date());

  // Загрузка профиля + инициализация Telegram
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as Partial<Profile>;
        // Старые профили хранили id мок-команд без сведений о них — такие команды сбрасываем.
        if (!saved.teamCache) Object.assign(saved, { teams: [], teamCache: {} });
        // Дисциплины, ставшие недоступными (например, баскетбол), из профиля убираем
        if (saved.sports) saved.sports = saved.sports.filter(isAvailable);
        setProfile({ ...defaultProfile(), ...saved });
      }
    } catch {}
    const wa = getWebApp();
    if (wa) {
      setInTelegram(true);
      setUser(wa.initDataUnsafe.user);
      wa.ready();
      wa.expand();
      try {
        wa.setHeaderColor("#EAE8E4");
        wa.setBackgroundColor("#EAE8E4");
        wa.setBottomBarColor?.("#EAE8E4");
        wa.disableVerticalSwipes?.();
      } catch {}
      // Авторизация через initData (мок: сервер только проверяет подпись).
      fetch("/api/auth/telegram", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ initData: wa.initData }),
      }).catch(() => {});
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  }, [ready, profile]);

  // Тикаем раз в 30 сек — обратный отсчёт и статусы live.
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  // События с «API-шлюза»
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    setEventsLoading(true);
    fetch(`/api/events?tz=${encodeURIComponent(profile.tz)}`)
      .then((r) => r.json())
      .then((data: { events: SportEvent[] }) => alive && setEvents(data.events))
      .catch(() => alive && setEvents([]))
      .finally(() => alive && setEventsLoading(false));
    return () => {
      alive = false;
    };
  }, [ready, profile.tz]);

  const update = useCallback<Ctx["update"]>((patch) => {
    setProfile((p) => ({ ...p, ...(typeof patch === "function" ? patch(p) : patch) }));
  }, []);

  const reset = useCallback(() => setProfile(defaultProfile()), []);

  const myEvents = useMemo(() => {
    const teamSports = new Set(
      profile.teams.map((id) => profile.teamCache[id]?.sport).filter(Boolean) as string[],
    );
    return events
      .filter((e) => matchesProfile(e, profile, teamSports))
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  }, [events, profile]);

  const value = useMemo(
    () => ({ ready, profile, update, reset, user, inTelegram, events, eventsLoading, myEvents, now }),
    [ready, profile, update, reset, user, inTelegram, events, eventsLoading, myEvents, now],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): Ctx {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
