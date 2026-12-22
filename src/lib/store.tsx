"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Profile, SportEvent, Team } from "./types";
import { f1PickById, isF1Pick } from "./f1-grid";
import { detectTimezone } from "./time";
import { getWebApp, type TelegramUser } from "./telegram";
import { matchesProfile } from "./events";
import { isAvailable } from "./catalog";
import { detectLang, isLang, messages, type Lang, type Messages } from "./i18n";
import { isThemePref, resolveTheme, THEME_BG, type Theme } from "./theme";

const STORAGE_KEY = "aconite.profile.v1";
/** Сколько ждать профиль с сервера при открытии в Telegram, прежде чем показать локальный */
const SERVER_TIMEOUT_MS = 6000;
/** Пауза перед сохранением на сервер: серия быстрых изменений уходит одним запросом */
const SAVE_DEBOUNCE_MS = 600;
/** Как часто обновлять расписание в открытом приложении: источники сами обновляются раз в час и реже */
const EVENTS_REFRESH_MS = 10 * 60_000;

/** Привести сохранённый профиль (из браузера или с сервера) к текущей форме */
function normalizeProfile(saved: Partial<Profile>): Profile {
  // Старые профили хранили id мок-команд без сведений о них — такие команды сбрасываем.
  if (!saved.teamCache) Object.assign(saved, { teams: [], teamCache: {} });
  // Дисциплины, ставшие недоступными (например, баскетбол), из профиля убираем
  if (saved.sports) saved.sports = saved.sports.filter(isAvailable);
  // Профили до появления английского: язык по устройству
  if (!isLang(saved.lang)) saved.lang = deviceLang();
  if (!isThemePref(saved.theme)) delete saved.theme;
  return { ...defaultProfile(), ...saved };
}

interface ServerProfile {
  /** null — профиля ещё нет или его удалили через бота */
  profile: Profile | null;
  /** Метка записи: «создание.правка ботом» — меняется, если профиль удалили или изменили через бота */
  rev: string;
}

/** Профиль пользователя Telegram на сервере. undefined — сервер недоступен. */
async function fetchServerProfile(initData: string): Promise<ServerProfile | undefined> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), SERVER_TIMEOUT_MS);
  try {
    const res = await fetch("/api/profile", { headers: { authorization: `tma ${initData}` }, signal: ctrl.signal });
    if (!res.ok) return undefined;
    const data = (await res.json()) as { profile: Partial<Profile> | null; rev: string };
    return { profile: data.profile ? normalizeProfile(data.profile) : null, rev: data.rev };
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

/** Поля профиля, которые пользователь поменял здесь по сравнению с последним сохранённым (JSON) */
function changedFields(savedJson: string, profile: Profile): Partial<Profile> {
  if (!savedJson) return {};
  const saved = JSON.parse(savedJson) as Record<string, unknown>;
  return Object.fromEntries(
    Object.entries(profile).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(saved[k])),
  ) as Partial<Profile>;
}

/** true — сервер отказал: профиль удалили или изменили через бота, пока приложение было открыто */
function putServerProfile(initData: string, profile: Profile, rev: string, keepalive = false): Promise<boolean> {
  return fetch("/api/profile", {
    method: "PUT",
    headers: { "content-type": "application/json", authorization: `tma ${initData}` },
    body: JSON.stringify({ profile, rev }),
    keepalive,
  }).then((r) => r.status === 409, () => false);
}

/** Профиль по умолчанию: футбол, F1 и CS2 без выбранных команд (показываются все матчи дисциплины). */
/** Язык устройства: Telegram, иначе браузер */
function deviceLang(): Lang {
  const tgLang = getWebApp()?.initDataUnsafe.user?.language_code;
  return detectLang(tgLang ?? (typeof navigator !== "undefined" ? navigator.language : "ru"));
}

export function defaultProfile(): Profile {
  return {
    onboarded: false,
    lang: deviceLang(),
    tz: detectTimezone(),
    tzAuto: true,
    sports: ["football", "f1", "cs2"],
    teams: [],
    teamCache: {},
    f1All: true,
    digest: { enabled: true, time: "09:00" },
    reminders: { enabled: true, lead: "1h" },
    showScores: true,
    resultNotify: true,
    eventReminders: {},
    theme: "light",
  };
}

interface Ctx {
  ready: boolean;
  profile: Profile;
  update: (patch: Partial<Profile> | ((p: Profile) => Partial<Profile>)) => void;
  reset: () => void;
  user?: TelegramUser;
  inTelegram: boolean;
  /** Язык интерфейса и тексты на нём */
  lang: Lang;
  m: Messages;
  /** Где хранится профиль: в Telegram-аккаунте (на сервере) или только в этом браузере */
  profileStore: "server" | "local";
  events: SportEvent[];
  eventsLoading: boolean;
  /** Расписание не загрузилось и показать нечего */
  eventsError: boolean;
  reloadEvents: () => void;
  /** Тема, которая сейчас на экране (для «по времени суток» — по часам) */
  theme: Theme;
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
  const revRef = useRef("");
  const [events, setEvents] = useState<SportEvent[]>([]);
  const [eventsBusy, setEventsBusy] = useState(true);
  const [eventsFailed, setEventsFailed] = useState(false);
  /** Растёт — загрузить события заново */
  const [eventsRun, setEventsRun] = useState(0);
  /** Когда события загружали в последний раз; 0 — не получилось, пробуем снова при первой возможности */
  const eventsAtRef = useRef(0);
  const [now, setNow] = useState(() => new Date());

  // В Telegram главный — сервер. Нет профиля там — начинаем с чистого, а не с копии из браузера:
  // иначе удалённый через /delete профиль возвращался бы при первом же открытии приложения.
  const applyServer = useCallback((server: ServerProfile) => {
    revRef.current = server.rev;
    sentRef.current = server.profile ? JSON.stringify(server.profile) : "";
    setProfile(server.profile ?? defaultProfile());
  }, []);

  /**
   * Не удалили и не изменили ли профиль через бота, пока приложение было открыто или свёрнуто.
   * mine — правки отсюда, которые сервер не принял: если профиль не удалён, накладываем их поверх нового.
   */
  const checkServer = useCallback(async (mine: Partial<Profile> = {}) => {
    const initData = initDataRef.current;
    if (!initData) return;
    const server = await fetchServerProfile(initData);
    if (!server || server.rev === revRef.current) return;
    const sameRecord = server.rev.split(".")[0] === revRef.current.split(".")[0];
    applyServer(server);
    if (sameRecord && server.profile && Object.keys(mine).length) setProfile({ ...server.profile, ...mine });
  }, [applyServer]);

  /** Обновить устаревшее расписание: иначе матч, который закончился, пока приложение открыто, так и висел бы «В эфире» */
  const refreshEvents = useCallback(() => {
    if (document.visibilityState === "visible" && Date.now() - eventsAtRef.current > EVENTS_REFRESH_MS) setEventsRun((n) => n + 1);
  }, []);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      void checkServer();
      refreshEvents();
    };
    document.addEventListener("visibilitychange", onVisible);
    // Telegram на компьютере: окно приложения видно рядом с чатом, меняется только фокус
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [checkServer, refreshEvents]);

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
          applyServer(server);
        }
        setReady(true);
      });
      return () => {
        alive = false;
      };
    }
    setReady(true);
  }, [applyServer]);

  // Сохранение: в браузер сразу, на сервер — с небольшой паузой
  useEffect(() => {
    if (!ready) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    const initData = initDataRef.current;
    const json = JSON.stringify(profile);
    if (profileStore !== "server" || !initData || json === sentRef.current) return;
    const send = (keepalive = false) => {
      if (json === sentRef.current) return;
      const saved = sentRef.current;
      sentRef.current = json;
      void putServerProfile(initData, profile, revRef.current, keepalive).then((stale) => {
        if (stale) void checkServer(changedFields(saved, profile));
      });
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
  }, [ready, profile, profileStore, checkServer]);

  // Тикаем раз в 30 сек — обратный отсчёт и статусы live, заодно проверяем, не устарело ли расписание.
  useEffect(() => {
    const id = setInterval(() => {
      setNow(new Date());
      refreshEvents();
    }, 30_000);
    return () => clearInterval(id);
  }, [refreshEvents]);

  // События с «API-шлюза». Не загрузились — прежние остаются на экране, а если их не было, экраны покажут ошибку.
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    eventsAtRef.current = Date.now();
    setEventsBusy(true);
    fetch(`/api/events?tz=${encodeURIComponent(profile.tz)}&lang=${profile.lang}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`events: ${r.status}`))))
      .then((data: { events: SportEvent[] }) => {
        if (!alive) return;
        setEvents(data.events);
        setEventsFailed(false);
      })
      .catch(() => {
        if (!alive) return;
        eventsAtRef.current = 0;
        setEventsFailed(true);
      })
      .finally(() => alive && setEventsBusy(false));
    return () => {
      alive = false;
    };
  }, [ready, profile.tz, profile.lang, eventsRun]);

  /** Кнопка «Повторить» */
  const reloadEvents = useCallback(() => {
    setEventsFailed(false);
    setEventsBusy(true);
    setEventsRun((n) => n + 1);
  }, []);

  useEffect(() => {
    document.documentElement.lang = profile.lang;
  }, [profile.lang]);

  // Тема: атрибут на <html> (палитра в globals.css), шапка и нижняя панель Telegram, meta theme-color.
  // now тикает раз в 30 сек — в режиме «по времени суток» тема переключится сама.
  const theme = resolveTheme(profile.theme, profile.tz, now);
  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") root.dataset.theme = "dark";
    else delete root.dataset.theme;
    const bg = THEME_BG[theme];
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", bg);
    const wa = getWebApp();
    if (!wa) return;
    try {
      wa.setHeaderColor(bg);
      wa.setBackgroundColor(bg);
      wa.setBottomBarColor?.(bg);
    } catch {}
  }, [theme]);

  // Названия выбранных команд хранятся в профиле (teamCache) — при смене языка обновляем их
  const teamsLangRef = useRef<string>("");
  useEffect(() => {
    if (!ready) return;
    const ids = Object.keys(profile.teamCache);
    const key = `${profile.lang}:${ids.sort().join(",")}`;
    if (!ids.length || teamsLangRef.current === key) return;
    teamsLangRef.current = key;
    // Пилоты и команды F1 — из встроенного состава, остальные — с сервера
    const local = ids.map((id) => (isF1Pick(id) ? f1PickById(id, profile.lang) : undefined)).filter((t): t is Team => !!t);
    const remote = ids.filter((id) => !isF1Pick(id));
    (remote.length
      ? fetch(`/api/teams?ids=${remote.map(encodeURIComponent).join(",")}&lang=${profile.lang}`).then((r) => r.json())
      : Promise.resolve({ teams: [] as Team[] })
    )
      .then((d: { teams: Team[] }) => {
        d = { teams: [...(d.teams ?? []), ...local] };
        if (!d.teams.length) return;
        setProfile((p) => {
          const teamCache = { ...p.teamCache };
          for (const t of d.teams) if (teamCache[t.id]) teamCache[t.id] = { ...teamCache[t.id], ...t };
          return { ...p, teamCache };
        });
      })
      .catch(() => {});
  }, [ready, profile.lang, profile.teamCache]);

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

  // Заглушка и ошибка — только пока показать нечего: обновление уже загруженного расписания на экране не видно
  const eventsLoading = eventsBusy && !eventsFailed && !events.length;
  const eventsError = eventsFailed && !events.length;

  const value = useMemo(
    () => ({
      ready, profile, update, reset, user, inTelegram, profileStore, events, eventsLoading, eventsError, reloadEvents, myEvents, now, theme,
      lang: profile.lang, m: messages(profile.lang),
    }),
    [ready, profile, update, reset, user, inTelegram, profileStore, events, eventsLoading, eventsError, reloadEvents, myEvents, now, theme],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): Ctx {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
