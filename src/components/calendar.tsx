"use client";

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/lib/store";
import { eventDay, isOff, matchesProfile, sportTag } from "@/lib/events";
import { getWebApp, haptic } from "@/lib/telegram";
import { addDays, dayKey, formatDayMonth, formatDayShort, formatMonth, formatTime } from "@/lib/time";
import type { CalendarEvent } from "@/lib/types";
import { IconChevron } from "./icons";
import { Counter } from "./ui";
import { EventLink } from "./event-link";

/** Текущий месяц и три следующих */
const MONTHS = 4;
/** Длительность закрытия — как у .cal[data-state="closing"] в globals.css */
const CLOSE_MS = 240;
/** Насколько потянуть панель вниз, чтобы она закрылась */
const DRAG_CLOSE_PX = 90;
/** Больше отмеченных дней — без волны: столько анимаций сразу тормозили бы слабый телефон */
const WAVE_MAX_DAYS = 45;
const CACHE_MS = 10 * 60_000;
/** Дальние события не загрузились — пробуем снова, пока календарь открыт */
const RETRY_MS = 5000;
/** На столько дней вперёд события уже есть в приложении (/api/events) */
const NEAR_DAYS = 8;

let cache: { lang: string; at: number; data: Promise<CalendarEvent[]> } | null = null;

/** Дальние события грузим только когда календарь открывают: запуск приложения от них не зависит */
function loadCalendar(lang: string, tz: string): Promise<CalendarEvent[]> {
  if (cache?.lang === lang && Date.now() - cache.at < CACHE_MS) return cache.data;
  const data = fetch(`/api/calendar?lang=${lang}&tz=${encodeURIComponent(tz)}`)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`calendar: ${r.status}`))))
    .then((d: { events: CalendarEvent[] }) => d.events);
  const entry = { lang, at: Date.now(), data };
  cache = entry;
  // Не загрузилось — при следующем открытии пробуем снова
  data.catch(() => {
    if (cache === entry) cache = null;
  });
  return data;
}

/** Любая неделя с понедельника — для подписей ПН…ВС */
const WEEK = Array.from({ length: 7 }, (_, i) => `2027-03-0${i + 1}`);

const pad = (n: number) => String(n).padStart(2, "0");

/** Дни месяца и сколько пустых клеток перед первым (неделя с понедельника). Прошедшие недели не показываем */
function monthGrid(first: string, today: string) {
  const [y, m] = first.split("-").map(Number);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const blank = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const days = Array.from({ length: count }, (_, i) => `${first.slice(0, 8)}${pad(i + 1)}`);
  const past = days.filter((d) => d < today).length;
  const skip = Math.max(0, Math.floor((blank + past) / 7) * 7 - blank);
  return { blank: skip ? 0 : blank, days: days.slice(skip) };
}

const Month = memo(function Month({ first, index, today, marked, selected }: {
  first: string;
  index: number;
  today: string;
  /** Отмеченные дни месяца через запятую — строкой, чтобы месяц не перерисовывался без причины */
  marked: string;
  selected: string | null;
}) {
  const { m, lang } = useApp();
  const { blank, days } = monthGrid(first, today);
  const on = new Set(marked.split(","));
  return (
    <section className="cal-month" style={{ "--i": index } as React.CSSProperties}>
      <h3 className="cal-month-name">{formatMonth(first, lang)}</h3>
      <div className="cal-grid">
        {days.map((d, i) => {
          const has = on.has(d);
          const cell = blank + i;
          return (
            <button
              key={d}
              type="button"
              data-day={d}
              className={`cal-day${has ? " on" : ""}`}
              style={{
                ...(i === 0 && blank ? { gridColumnStart: blank + 1 } : {}),
                // Волна идёт по диагонали: слева сверху — вниз направо
                ...(has ? { "--d": `${index * 70 + Math.floor(cell / 7) * 30 + (cell % 7) * 14}ms` } : {}),
              } as React.CSSProperties}
              disabled={d < today}
              aria-pressed={d === selected}
              aria-current={d === today ? "date" : undefined}
              aria-label={`${formatDayMonth(d, lang)}${has ? `, ${m.calendar.has}` : ""}`}
            >
              {Number(d.slice(8))}
            </button>
          );
        })}
      </div>
    </section>
  );
});

function CalendarSheet({ onClose }: { onClose: () => void }) {
  const { profile, myEvents, now, m, lang } = useApp();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const monthsRef = useRef<HTMLDivElement>(null);
  const shadeRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"closed" | "open" | "closing">("closed");
  /** null — дальние события ещё не пришли */
  const [far, setFar] = useState<CalendarEvent[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [run, setRun] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);

  const today = dayKey(now, profile.tz);

  useEffect(() => {
    let alive = true;
    let retry: ReturnType<typeof setTimeout>;
    loadCalendar(lang, profile.tz).then(
      (events) => {
        if (!alive) return;
        setFar(events);
        setFailed(false);
      },
      () => {
        if (!alive) return;
        setFailed(true);
        retry = setTimeout(() => setRun((n) => n + 1), RETRY_MS);
      },
    );
    return () => {
      alive = false;
      clearTimeout(retry);
    };
  }, [lang, profile.tz, run]);

  const months = useMemo(() => {
    const [y, mm] = today.split("-").map(Number);
    return Array.from({ length: MONTHS }, (_, i) => {
      const d = new Date(Date.UTC(y, mm - 1 + i, 1));
      return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-01`;
    });
  }, [today]);

  /** Ближайшие дни уже есть в приложении и свежее, дальние — из календаря */
  const byDay = useMemo(() => {
    const teamSports = new Set(profile.teams.map((id) => profile.teamCache[id]?.sport).filter(Boolean) as string[]);
    const all = new Map<string, CalendarEvent>();
    for (const e of far ?? []) if (matchesProfile(e, profile, teamSports)) all.set(e.id, e);
    for (const e of myEvents) all.set(e.id, e);
    const days = new Map<string, CalendarEvent[]>();
    for (const e of [...all.values()].sort((a, b) => a.startsAt.localeCompare(b.startsAt))) {
      const key = eventDay(e, profile.tz);
      if (key < today) continue;
      const list = days.get(key);
      if (list) list.push(e);
      else days.set(key, [e]);
    }
    return days;
  }, [far, myEvents, profile, today]);

  /** Перенесённые и отменённые видны в списке дня, но сам день не отмечают */
  const marked = useMemo(
    () => [...byDay].filter(([, list]) => list.some((e) => !isOff(e))).map(([day]) => day).sort(),
    [byDay],
  );
  // Пока день не выбран — ближайший с событиями
  const selected = picked ?? marked[0] ?? today;
  const list = byDay.get(selected) ?? [];
  // Дальний день, а данные не пришли: «нет событий» было бы неправдой
  const unknown = !far && selected > addDays(today, NEAR_DAYS);

  const close = useCallback(() => {
    // Панель могли отпустить на полпути — дальше её двигает CSS
    if (sheetRef.current) sheetRef.current.style.transform = "";
    if (shadeRef.current) shadeRef.current.style.opacity = "";
    setState("closing");
  }, []);

  useEffect(() => {
    if (state !== "closing") return;
    const t = setTimeout(() => {
      // Закрываем до удаления с экрана: тогда браузер сам вернёт фокус на счётчик
      dialogRef.current?.close();
      onClose();
    }, CLOSE_MS);
    return () => clearTimeout(t);
  }, [state, onClose]);

  useLayoutEffect(() => {
    const dialog = dialogRef.current!;
    const root = document.documentElement;
    // На компьютере вместе с прокруткой пропадает и полоса справа — держим её место, чтобы экран не дёрнулся
    const bar = window.innerWidth - root.clientWidth;
    root.style.overflow = "hidden";
    if (bar) root.style.paddingRight = `${bar}px`;
    dialog.showModal();
    sheetRef.current!.focus({ preventScroll: true });
    // showModal ставит фокус внутрь спрятанной панели и прокручивает к ней — тогда она появлялась бы сразу, без выезда
    dialog.scrollTop = 0;
    // Один кадр панель стоит за экраном, на следующем — поехала
    let raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => setState("open"));
    });
    return () => {
      cancelAnimationFrame(raf);
      dialog.close();
      root.style.overflow = "";
      root.style.paddingRight = "";
    };
  }, []);

  // Системная «назад» в Telegram закрывает календарь, а не приложение.
  // Layout, как у BackButton: иначе при уходе на событие уборка спрятала бы уже его кнопку
  useLayoutEffect(() => {
    const wa = getWebApp();
    if (!wa) return;
    wa.BackButton.onClick(close);
    wa.BackButton.show();
    return () => {
      wa.BackButton.offClick(close);
      wa.BackButton.hide();
    };
  }, [close]);

  // Панель идёт за пальцем. Двигаем её напрямую, без React: на каждый кадр меняется только transform
  const dragTo = (dy: number) => {
    const sheet = sheetRef.current!;
    sheet.dataset.drag = "";
    sheet.style.transform = `translate3d(0, ${dy}px, 0)`;
    shadeRef.current!.style.opacity = String(1 - Math.min(1, dy / sheet.offsetHeight));
  };
  const dragEnd = useCallback((dy: number, ms: number) => {
    delete sheetRef.current!.dataset.drag;
    if (dy > DRAG_CLOSE_PX || (dy > 24 && dy / Math.max(1, ms) > 0.35)) return close();
    sheetRef.current!.style.transform = "";
    shadeRef.current!.style.opacity = "";
  }, [close]);

  // За верх панели можно тянуть всегда
  const drag = useRef({ id: -1, y: 0, t: 0, dy: 0, moved: false });
  const onDown = (ev: React.PointerEvent) => {
    if (state !== "open" || !ev.isPrimary || ev.button) return;
    drag.current = { id: ev.pointerId, y: ev.clientY, t: ev.timeStamp, dy: 0, moved: false };
  };
  const onMove = (ev: React.PointerEvent) => {
    const d = drag.current;
    if (ev.pointerId !== d.id) return;
    d.dy = Math.max(0, ev.clientY - d.y);
    if (!d.moved) {
      if (d.dy < 8) return;
      d.moved = true;
      ev.currentTarget.setPointerCapture(ev.pointerId);
    }
    dragTo(d.dy);
  };
  const onUp = (ev: React.PointerEvent) => {
    const d = drag.current;
    if (ev.pointerId !== d.id) return;
    d.id = -1;
    if (d.moved) dragEnd(ev.type === "pointerup" ? d.dy : 0, ev.timeStamp - d.t);
  };

  // За сами месяцы — только когда они прокручены до верха и тянут вниз, иначе это обычная прокрутка.
  // Слушатель не пассивный: первое же движение нужно забрать у прокрутки
  useEffect(() => {
    const el = monthsRef.current!;
    let from: { x: number; y: number; t: number } | null = null;
    let base = 0;
    let dy = -1;
    const start = (ev: TouchEvent) => {
      const p = ev.touches[0];
      from = ev.touches.length === 1 && el.scrollTop <= 0 ? { x: p.clientX, y: p.clientY, t: ev.timeStamp } : null;
      dy = -1;
    };
    const move = (ev: TouchEvent) => {
      if (!from) return;
      const p = ev.touches[0];
      const down = p.clientY - from.y;
      if (dy < 0) {
        if (down <= Math.abs(p.clientX - from.x) || !ev.cancelable) {
          from = null;
          return;
        }
        // Палец уже сдвинулся на несколько точек — начинаем с нуля, чтобы панель не прыгнула
        base = down;
      }
      ev.preventDefault();
      dy = Math.max(0, down - base);
      dragTo(dy);
    };
    const end = (ev: TouchEvent) => {
      if (from && dy >= 0) dragEnd(ev.type === "touchend" ? dy : 0, ev.timeStamp - from.t);
      from = null;
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
    };
  }, [dragEnd]);

  const pick = (ev: React.MouseEvent) => {
    const day = (ev.target as HTMLElement).closest<HTMLElement>("[data-day]")?.dataset.day;
    if (!day || day === selected) return;
    haptic();
    setPicked(day);
  };

  return (
    <dialog
      ref={dialogRef}
      className="cal"
      data-state={state}
      aria-label={m.calendar.title}
      onCancel={(ev) => {
        ev.preventDefault();
        close();
      }}
    >
      <div ref={shadeRef} className="cal-shade" onClick={close} />
      <div ref={sheetRef} className="cal-sheet" tabIndex={-1}>
        <div className="cal-drag" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <button
            type="button"
            className="cal-grip"
            aria-label={m.calendar.close}
            onClick={() => {
              // Это был не тап, а конец перетаскивания
              if (drag.current.moved) drag.current.moved = false;
              else close();
            }}
          />
          <div className="cal-week" aria-hidden="true">
            {WEEK.map((d) => <span key={d}>{formatDayShort(d, lang).split(" ")[0]}</span>)}
          </div>
        </div>
        <div ref={monthsRef} className={`cal-months${marked.length <= WAVE_MAX_DAYS ? " wave" : ""}`} onClick={pick}>
          {months.map((first, i) => {
            const month = first.slice(0, 7);
            return (
              <Month
                key={first}
                first={first}
                index={i}
                today={today}
                marked={marked.filter((d) => d.startsWith(month)).join(",")}
                selected={selected.startsWith(month) ? selected : null}
              />
            );
          })}
        </div>
        <div key={selected} className="cal-list" aria-live="polite">
          <h2 className="day-h">
            {formatDayShort(selected, lang).split(" ")[0]} {formatDayMonth(selected, lang)}
            {!list.length && (!unknown || failed) && <span className="muted"> · {unknown ? m.common.noData : m.week.none}</span>}
          </h2>
          {list.map((e, i) => (
            <EventLink key={e.id} id={e.id} className={`crow${isOff(e) ? " off" : ""}`} style={{ "--i": Math.min(i, 5) } as React.CSSProperties}>
              <span className={`time${e.timeTbd ? " tbd" : ""}`}>{e.timeTbd ? m.calendar.tbd : formatTime(new Date(e.startsAt), profile.tz)}</span>
              <span className="title">{e.sport === "f1" ? `${e.title} · ${e.shortName ?? e.tournament}` : e.title}</span>
              {isOff(e) ? <span className="off-mark">{m.event.status[e.status]}</span> : <span className="mini-tag">{sportTag(e, lang)}</span>}
            </EventLink>
          ))}
        </div>
      </div>
    </dialog>
  );
}

/** Счётчик в шапке, по нажатию — календарь */
export function CalendarCounter(props: { main: string; rest?: string; states: boolean[] }) {
  const { m, lang, profile } = useApp();
  const [open, setOpen] = useState(false);
  const onClose = useCallback(() => setOpen(false), []);
  return (
    <>
      <button
        type="button"
        className="cal-open"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${props.main} ${props.rest ?? ""}. ${m.calendar.open}`}
        // Загрузка начинается с касанием: пока панель выезжает, данные обычно уже пришли
        onPointerDown={() => void loadCalendar(lang, profile.tz).catch(() => {})}
        onClick={() => {
          haptic("light");
          setOpen(true);
        }}
      >
        <Counter {...props} icon={<IconChevron size={16} />} />
      </button>
      {open && <CalendarSheet onClose={onClose} />}
    </>
  );
}
