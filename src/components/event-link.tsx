"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, ViewTransition } from "react";
import { loadEvent } from "@/lib/event-load";
import { useApp } from "@/lib/store";

/**
 * Открытие и закрытие события: карточка из списка вырастает в шапку события, при возврате — сжимается обратно.
 * Открытие анимирует React (<ViewTransition>), возврат — мы сами: переход «назад» по истории React не анимирует.
 * Как это выглядит — в globals.css, блок «Открытие и закрытие события».
 */
const OPEN = "event-open";
const OPEN_TYPES = [OPEN];
const MORPH = "event-morph";
/** Карточка и шапка — одно целое только при открытии; при смене вкладок и прочих переходах не участвуют */
const SHARE = { [OPEN]: MORPH, default: "none" };
/** Прежняя страница не появилась за это время — не держим экран, она откроется без анимации */
const LEAVE_MAX_MS = 400;

const morphName = (id: string) => `event-${id}`;

/** Событие открыли из приложения. Если сразу по ссылке из бота — возвращаться по истории некуда */
let openedHere = false;
/** Прокрутка списка в этот момент */
let openedAt = 0;
let closing = false;

/** Пока идёт анимация, браузер показывает снимки и нажатия до страницы не доходят. Коснулись — сразу завершаем её */
function finishOnTouch() {
  addEventListener(
    "pointerdown",
    () => {
      for (const a of document.getAnimations()) {
        if ((a.effect as KeyframeEffect | null)?.pseudoElement?.startsWith("::view-transition")) a.finish();
      }
    },
    { once: true, capture: true },
  );
}

/** Ссылка на событие: всё, что ведёт на /event/…, — через неё */
export function EventLink({ id, children, ...rest }: { id: string; className: string; style?: React.CSSProperties; children: React.ReactNode }) {
  const { events, lang } = useApp();
  const [touched, setTouched] = useState(false);
  // Имя — только у нажатой карточки: одно событие бывает на экране дважды (в списке и в календаре)
  const [opening, setOpening] = useState(false);
  return (
    <ViewTransition name={opening ? morphName(id) : undefined} share={SHARE} default="none">
      <Link
        href={`/event/${id}`}
        data-event={id}
        // Страница события загружается уже в момент касания, а не после него
        prefetch={touched || null}
        transitionTypes={OPEN_TYPES}
        onPointerDown={() => {
          setTouched(true);
          if (!events.some((e) => e.id === id)) loadEvent(id, lang);
        }}
        onClick={(ev) => {
          openedHere = true;
          openedAt = scrollY;
          lookOf(ev.currentTarget);
          // Без имени, заданного явно, React исключает из перехода всё, кроме карточки, — список пропадал бы, а не гас
          document.documentElement.style.setProperty("view-transition-name", "root");
          finishOnTouch();
          setOpening(true);
        }}
        {...rest}
      >
        {children}
      </Link>
    </ViewTransition>
  );
}

/** Шапка события, в которую вырастает карточка */
export function EventHero({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <ViewTransition name={morphName(id)} share={SHARE} default="none">
      {children}
    </ViewTransition>
  );
}

/** Ждём, пока страница события уйдёт с экрана. Таймеры, а не кадры: на время снимка браузер кадры не рисует */
function gone(el: Element) {
  return new Promise<void>((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      watch.disconnect();
      resolve();
    };
    const watch = new MutationObserver(() => {
      if (!el.isConnected) finish();
    });
    const timer = setTimeout(finish, LEAVE_MAX_MS);
    watch.observe(document.body, { childList: true, subtree: true });
  });
}

/** Цвет и скругление карточки: из них шапка вырастает и к ним возвращается */
function lookOf(card: HTMLElement) {
  const { backgroundColor, borderRadius } = getComputedStyle(card);
  document.documentElement.style.setProperty("--event-card", backgroundColor);
  document.documentElement.style.setProperty("--event-card-radius", borderRadius);
}

function mark(el: HTMLElement, on: boolean) {
  el.style.setProperty("view-transition-name", on ? MORPH : "");
  el.style.setProperty("view-transition-class", on ? `${MORPH} event-close` : "");
}

/** Закрыть событие: вернуться туда, откуда открыли, а если открыли по ссылке из бота — на «Сегодня» */
export function useCloseEvent(id: string) {
  const router = useRouter();
  useEffect(() => {
    if (!openedHere) router.prefetch("/");
  }, [router]);

  return useCallback(() => {
    // Второе нажатие подряд увело бы на страницу дальше
    if (closing) return;
    const leave = () => (openedHere ? router.back() : router.replace("/"));
    const hero = document.querySelector<HTMLElement>("[data-event-hero]");
    if (!hero || !document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return leave();

    const root = document.documentElement;
    closing = true;
    finishOnTouch();
    let card: HTMLElement | undefined;
    mark(hero, true);
    const transition = document.startViewTransition(async () => {
      leave();
      await gone(hero);
      // Браузер вернёт прокрутку позже, чем сделает снимок, — карточка оказалась бы не на своём месте
      if (openedHere) scrollTo(0, openedAt);
      // Карточки может не быть: событие открыли из календаря или она за краем экрана — тогда шапка просто растворится
      card = [...document.querySelectorAll<HTMLElement>(`[data-event="${CSS.escape(id)}"]`)].find((el) => {
        const r = el.getBoundingClientRect();
        return r.bottom > 0 && r.top < innerHeight;
      });
      if (!card) return;
      lookOf(card);
      mark(card, true);
    });
    // Браузер может пропустить анимацию (например, экран погас) — сам возврат при этом состоится
    transition.ready.catch(() => {});
    transition.finished.finally(() => {
      closing = false;
      mark(hero, false);
      if (card) mark(card, false);
      root.style.removeProperty("--event-card");
      root.style.removeProperty("--event-card-radius");
      root.style.removeProperty("view-transition-name");
    });
  }, [id, router]);
}
