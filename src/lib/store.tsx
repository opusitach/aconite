"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Profile, SportEvent } from "./types";
import { detectTimezone } from "./time";
import { getWebApp, type TelegramUser } from "./telegram";
import { matchesProfile } from "./events";
import { isAvailable } from "./catalog";

const STORAGE_KEY = "aconite.profile.v1";
/** Сколько ждать профиль с сервера при открытии в Telegram, прежде чем показать локальный */
const SERVER_TIMEOUT_MS = 6000;
/** Пауза перед сохранением на сервер: серия быстрых изменений уходит одним запросом */
const SAVE_DEBOUNCE_MS = 600;

/** Привести сохранённый профиль (из браузера или с сервера) к текущей форме */
function normalizeProfile(saved: Partial<Profile>): Profile {
  // Старые профили хранили id мок-команд без сведений о них — такие команды сбрасываем.
  if (!saved.teamCache) Object.assign(saved, { teams: [], teamCache: {} });
  // Дисциплины, ставшие недоступными (например, баскетбол), из профиля убираем
  if (saved.sports) saved.sports = saved.sports.filter(isAvailable);
  return { ...defaultProfile(), ...saved };
}

/** Профиль пользователя Telegram на сервере. undefined — сервер недоступен, null — профиля ещё нет. */
async function fetchServerProfile(initData: string): Promise<Profile | null | undefined> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), SERVER_TIMEOUT_MS);
  try {
    const res = await fetch("/api/profile", { headers: { authorization: `tma ${initData}` }, signal: ctrl.signal });
    if (!res.ok) return undefined;
    const data = (await res.json()) as { profile: Partial<Profile> | null };
    return data.profile ? normalizeProfile(data.profile) : null;
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

function putServerProfile(initData: string, profile: Profile, keepalive = false) {
  return fetch("/api/profile", {
    method: "PUT",
    headers: { "content-type": "application/json", authorization: `tma ${initData}` },
    body: JSON.stringify({ profile }),
    keepalive,
  }).catch(() => {});
}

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
  /** Где хранится профиль: в Telegram-аккаунте (на сервере) или только в этом браузере */
  profileStore: "server" | "local";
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
  const [profileStore, setProfileStore] = useState<"server" | "local">("local");
  const initDataRef = useRef("");
  /** Последний профиль, который сервер уже знает (JSON) — чтобы не отправлять одно и то же */
  const sentRef = useRef("");
  const [events, setEvents] = useState<SportEvent[]>([]);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [now, setNow] = useState(() => new Date());

  // Загрузка профиля + инициализация Telegram
  useEffect(() => {
    let local: Profile | undefined;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) local = normalizeProfile(JSON.parse(raw) as Partial<Profile>);
    } catch {}
    if (local) setProfile(local);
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
      // Профиль живёт в Telegram-аккаунте: сервер узнаёт пользователя по подписанному initData.
      const initData = wa.initData;
      let alive = true;
      fetchServerProfile(initData).then((server) => {
        if (!alive) return;
        if (server !== undefined) {
          initDataRef.current = initData;
          setProfileStore("server");
          if (server) {
            sentRef.current = JSON.stringify(server);
            setProfile(server);
          }
          // Профиля на сервере ещё нет — переносим туда настроенный в этом браузере
          // (дальше это сделает эффект сохранения)
        }
        setReady(true);
      });
      return () => {
        alive = false;
      };
    }
    setReady(true);
  }, []);

  // Сохранение: в браузер сразу, на сервер — с небольшой паузой
  useEffect(() => {
    if (!ready) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    const initData = initDataRef.current;
    const json = JSON.stringify(profile);
    if (profileStore !== "server" || !initData || json === sentRef.current) return;
    const send = (keepalive = false) => {
      if (json === sentRef.current) return;
      sentRef.current = json;
      putServerProfile(initData, profile, keepalive);
    };
    const timer = setTimeout(send, SAVE_DEBOUNCE_MS);
    // Если приложение закрывают до истечения паузы — успеть отправить
    const flush = () => {
      clearTimeout(timer);
      send(true);
    };
    window.addEventListener("pagehide", flush);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pagehide", flush);
    };
  }, [ready, profile, profileStore]);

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
    () => ({ ready, profile, update, reset, user, inTelegram, profileStore, events, eventsLoading, myEvents, now }),
    [ready, profile, update, reset, user, inTelegram, profileStore, events, eventsLoading, myEvents, now],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): Ctx {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
