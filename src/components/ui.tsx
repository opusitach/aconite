"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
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
}: {
  main: string;
  rest?: string;
  total?: number;
  on?: number;
  states?: boolean[];
}) {
  return (
    <div className="counter">
      <div className="counter-text">
        <span>{main}</span>
        {rest && <span className="muted">{rest}</span>}
      </div>
      <Pips states={states ?? Array.from({ length: total }, (_, i) => i < on)} />
    </div>
  );
}

export function Avatar({ asLink = true }: { asLink?: boolean }) {
  const { user } = useApp();
  const letter = (user?.first_name?.[0] ?? "A").toUpperCase();
  const inner = user?.photo_url ? <img src={user.photo_url} alt="" /> : letter;
  if (!asLink) return <span className="btn-avatar" aria-hidden="true">{inner}</span>;
  return (
    <Link href="/profile" className="btn-avatar" aria-label="Профиль">
      {inner}
    </Link>
  );
}

export function TzButton() {
  const { profile, now } = useApp();
  return (
    <Link href="/onboarding/timezone" className="btn-tz" aria-label={`Часовой пояс ${profile.tz}`}>
      {offsetLabel(profile.tz, now)}
    </Link>
  );
}

export function Tabs({ active }: { active: "today" | "tomorrow" | "week" }) {
  const items = [
    { id: "today", href: "/", label: "СЕГОДНЯ" },
    { id: "tomorrow", href: "/tomorrow", label: "ЗАВТРА" },
    { id: "week", href: "/week", label: "НЕДЕЛЯ" },
  ] as const;
  return (
    <nav className="tabs" aria-label="Период">
      {items.map((it) => (
        <Link
          key={it.id}
          href={it.href}
          className="tab"
          aria-current={active === it.id ? "page" : undefined}
          onClick={() => haptic()}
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
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className="switch"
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

export function Logo({ p, size }: { p: { short: string; logo?: string }; size?: number }) {
  const style = size ? { width: size, height: size, fontSize: size < 28 ? 8 : 10 } : undefined;
  return (
    <span className={p.logo ? "logo has-img" : "logo"} style={style}>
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
export function BackButton({ href }: { href?: string }) {
  const router = useRouter();
  const go = () => (href ? router.push(href) : router.back());

  useEffect(() => {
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
  }, [href]);

  return (
    <button type="button" className="btn-icon" aria-label="Назад" onClick={go}>
      <IconBack />
    </button>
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
