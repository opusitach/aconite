"use client";

import { usePathname, useRouter } from "next/navigation";
import { useApp } from "@/lib/store";
import { SPORTS, sportById } from "@/lib/catalog";
import { hasF1Picks } from "@/lib/f1-grid";
import { haptic } from "@/lib/telegram";
import type { Profile, SportId } from "@/lib/types";
import { BackButton, Counter } from "./ui";
import { IconCheck, IconNext } from "./icons";

/** Выбранные дисциплины, по которым есть шаг выбора команд (в порядке каталога) */
export const pickSports = (p: Profile) => SPORTS.filter((s) => s.available && p.sports.includes(s.id));

export const teamsPath = (sport: SportId) => `/onboarding/teams/${sport}`;

/** Шаги онбординга: часовой пояс, дисциплины и по шагу на каждую выбранную дисциплину */
export function onboardingSteps(p: Profile): string[] {
  return ["/onboarding/timezone", "/onboarding/sports", ...pickSports(p).map((s) => teamsPath(s.id))];
}

/** Выбор по дисциплине сделан: хотя бы одна команда, у F1 — весь чемпионат или пилоты/команды */
export function sportReady(p: Profile, sport: SportId): boolean {
  if (sportById(sport).wholeSeason) return p.f1All || hasF1Picks(p);
  return p.teams.some((id) => p.teamCache[id]?.sport === sport);
}

/** Первый шаг дисциплины, где ещё ничего не выбрано */
export function firstUnready(p: Profile): string | undefined {
  const s = pickSports(p).find((x) => !sportReady(p, x.id));
  return s && teamsPath(s.id);
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Шапка шага. В режиме редактирования профиля — кнопка назад в профиль. */
export function StepHeader() {
  const { profile, m } = useApp();
  const path = usePathname();
  const steps = onboardingSteps(profile);
  const i = Math.max(steps.indexOf(path), 0);
  return (
    <div className="topbar">
      <Counter main={m.onboarding.step(i + 1)} rest={`/${pad(steps.length)}`} total={steps.length} on={i + 1} />
      {profile.onboarded ? (
        <BackButton href="/profile" />
      ) : i === 0 ? (
        <span className="topbar-note">{m.onboarding.setup}</span>
      ) : (
        <BackButton href={steps[i - 1]} />
      )}
    </div>
  );
}

/**
 * Кнопка шага. Новый профиль — «Далее» по шагам, на последнем «Готово».
 * Редактирование — «Сохранить» в профиль; если в какой-то выбранной дисциплине ещё нет команд,
 * сначала ведёт туда («Далее»).
 */
export function StepFooter({ disabled, children }: { disabled?: boolean; children?: React.ReactNode }) {
  const { profile, update, m } = useApp();
  const router = useRouter();
  const path = usePathname();
  const steps = onboardingSteps(profile);
  const i = steps.indexOf(path);
  const editing = profile.onboarded;
  const unready = firstUnready(profile);
  const pending = editing && unready && unready !== path ? unready : undefined;
  const last = !editing && i === steps.length - 1;

  const onClick = () => {
    haptic(last || (editing && !pending) ? "success" : "light");
    if (editing) return router.push(pending ?? "/profile");
    if (last) {
      update({ onboarded: true });
      return router.replace("/");
    }
    router.push(steps[i + 1] ?? steps[0]);
  };

  const done = (editing && !pending) || last;
  return (
    <div className="bottom sticky">
      {children}
      <button type="button" className="btn-primary" disabled={disabled} onClick={onClick}>
        {editing && !pending ? m.onboarding.save : last ? m.onboarding.done : m.onboarding.next}
        {done ? <IconCheck /> : <IconNext />}
      </button>
    </div>
  );
}

/** Пока профиль из localStorage не прочитан, ничего не рисуем — чтобы не мигали дефолты. */
export function WhenReady({ children }: { children: React.ReactNode }) {
  const { ready } = useApp();
  return ready ? <>{children}</> : <main className="screen" />;
}
