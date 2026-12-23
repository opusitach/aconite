"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";
import { useApp } from "@/lib/store";
import { getWebApp, haptic } from "@/lib/telegram";
import { offsetLabel } from "@/lib/time";
import type { Participant } from "@/lib/types";
import { IconBack } from "./icons";

export function Pips({ states }: { states: boolean[] }) {
  return (
    <div className="pips" aria-hidden="true">
      {states.slice(0, 8).map((on, i) => (
        <span key={i} className={`pip${on ? " on" : ""}`} />
      ))}
    </div>
  );
}

export function Counter({
  main,
  rest,
  total = 0,
  on = 0,
  states,
  icon,
}: {
  main: string;
  rest?: string;
  total?: number;
  on?: number;
  /** Полоска — день (сегодня 1, завтра 2, неделя 7), цветная — в этот день есть события. Без states — шаги: total и on */
  states?: boolean[];
  /** Значок после текста: счётчик можно нажать */
  icon?: React.ReactNode;
}) {
  return (
    <div className="counter">
      <div className="counter-text">
        <span>{main}</span>
        {rest && <span className="muted">{rest}</span>}
        {icon}
      </div>
      <Pips states={states ?? Array.from({ length: total }, (_, i) => i < on)} />
    </div>
  );
}

export function Avatar({ asLink = true }: { asLink?: boolean }) {
  const { user, m } = useApp();
  const letter = (user?.first_name?.[0] ?? "A").toUpperCase();
  const inner = user?.photo_url ? <img src={user.photo_url} alt="" /> : letter;
  if (!asLink) return <span className="btn-avatar" aria-hidden="true">{inner}</span>;
  return (
    <Link href="/profile" className="btn-avatar" aria-label={m.common.profile}>
      {inner}
    </Link>
  );
}

export function TzButton() {
  const { profile, now, m } = useApp();
  return (
    <Link href="/onboarding/timezone" className="btn-tz" aria-label={`${m.common.tz} ${profile.tz}`}>
      {offsetLabel(profile.tz, now)}
    </Link>
  );
}

type TabId = "today" | "tomorrow" | "week";
const TAB_ORDER: TabId[] = ["today", "tomorrow", "week"];
/** Сколько на экране держится data-enter: чуть дольше самих анимаций в globals.css */
const TAB_ENTER_MS = 500;
/** С какой вкладки нажали. У каждой вкладки своя страница со своими Tabs, поэтому помним здесь */
let tabFrom: TabId | null = null;

export function Tabs({ active }: { active: TabId }) {
  const { m } = useApp();
  const ref = useRef<HTMLElement>(null);
  const index = TAB_ORDER.indexOf(active);

  // До первой отрисовки: плашка начинает с прежнего места, содержимое — сбоку. Открыли не с вкладки — без анимации
  useLayoutEffect(() => {
    const nav = ref.current!;
    const screen = nav.closest<HTMLElement>(".screen");
    if (!screen || !tabFrom || tabFrom === active) return;
    const from = TAB_ORDER.indexOf(tabFrom);
    nav.style.setProperty("--shift", String(from - index));
    nav.querySelectorAll<HTMLElement>(".tab")[from].dataset.was = "";
    screen.dataset.enter = from < index ? "next" : "prev";
    const t = setTimeout(() => {
      tabFrom = null;
      delete screen.dataset.enter;
    }, TAB_ENTER_MS);
    return () => clearTimeout(t);
  }, [active, index]);

  const items = [
    { id: "today", href: "/", label: m.common.today },
    { id: "tomorrow", href: "/tomorrow", label: m.common.tomorrow },
    { id: "week", href: "/week", label: m.common.week },
  ] as const;
  return (
    <nav ref={ref} className="tabs" style={{ "--i": index } as React.CSSProperties} aria-label={m.common.period}>
      {items.map((it) => (
        <Link
          key={it.id}
          href={it.href}
          className="tab"
          aria-current={active === it.id ? "page" : undefined}
          onClick={() => {
            haptic();
            tabFrom = active;
          }}
          replace
        >
          {it.label}
        </Link>
      ))}
    </nav>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className="switch"
      disabled={disabled}
      onClick={() => {
        haptic();
        onChange(!checked);
      }}
    >
      <span className="switch-track">
        <span className="switch-thumb" />
      </span>
    </button>
  );
}

export function Logo({ p, size }: { p: { short: string; logo?: string; photo?: boolean; color?: string; textColor?: string }; size?: number }) {
  const style = {
    ...(size ? { width: size, height: size, fontSize: size < 28 ? 8 : 10 } : {}),
    // Цвет команды F1 — фон под номером и под фото; цветной логотип команды — на белом
    ...(p.color && (!p.logo || p.photo) ? { background: p.color, color: p.textColor ?? "#fff", borderColor: p.color } : {}),
  };
  return (
    <span className={p.logo ? (p.photo ? "logo has-img photo" : "logo has-img") : "logo"} style={style}>
      {/* eslint-disable-next-line @next/next/no-img-element -- внешние логотипы источников, без оптимизации */}
      {p.logo ? <img src={p.logo} alt="" loading="lazy" referrerPolicy="no-referrer" /> : p.short}
    </span>
  );
}

export function Logos({ items, size = 30 }: { items: Participant[]; size?: number }) {
  return (
    <div className="logos">
      {items.map((p, i) => (
        <span
          key={p.id}
          className={p.logo ? "logo has-img" : "logo"}
          style={{ width: size, height: size, fontSize: size < 28 ? 8 : 10, marginLeft: i ? -size / 3 : 0 }}
          title={p.name}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- внешние логотипы источников */}
          {p.logo ? <img src={p.logo} alt="" loading="lazy" referrerPolicy="no-referrer" /> : p.short}
        </span>
      ))}
    </div>
  );
}

/** Кнопка «назад»: в Telegram — нативная BackButton, плюс видимая кнопка в шапке как в макете. */
export function BackButton({ href, onBack }: { href?: string; onBack?: () => void }) {
  const router = useRouter();
  const { m } = useApp();
  const go = () => (onBack ? onBack() : href ? router.push(href) : router.back());

  // Layout: обычные эффекты React откладывает до конца анимации открытия — кнопка появлялась бы с опозданием
  useLayoutEffect(() => {
    const wa = getWebApp();
    if (!wa) return;
    const handler = () => go();
    wa.BackButton.onClick(handler);
    wa.BackButton.show();
    return () => {
      wa.BackButton.offClick(handler);
      wa.BackButton.hide();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [href, onBack]);

  return (
    <button type="button" className="btn-icon" aria-label={m.common.back} onClick={go}>
      <IconBack />
    </button>
  );
}

/** Данные не загрузились: говорим об этом прямо, чтобы пустой экран не приняли за «событий нет» */
export function LoadError({ onRetry }: { onRetry: () => void }) {
  const { m } = useApp();
  return (
    <div className="empty" role="alert">
      <b>{m.common.loadFailed}</b>
      <span className="sub">{m.common.loadFailedSub}</span>
      <button
        type="button"
        className="btn-outline"
        style={{ marginTop: 8 }}
        onClick={() => {
          haptic();
          onRetry();
        }}
      >
        {m.common.retry}
      </button>
    </div>
  );
}

/** Пока профиль не загружен — пусто; если не пройден онбординг — отправляем туда. */
export function Guard({ children }: { children: React.ReactNode }) {
  const { ready, profile } = useApp();
  const router = useRouter();
  useEffect(() => {
    if (ready && !profile.onboarded) router.replace("/onboarding/timezone");
  }, [ready, profile.onboarded, router]);
  if (!ready || !profile.onboarded) return <main className="screen" />;
  return <>{children}</>;
}
