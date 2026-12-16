"use client";

import { useRouter } from "next/navigation";
import { useApp } from "@/lib/store";
import { haptic } from "@/lib/telegram";
import { BackButton, Counter } from "./ui";
import { IconCheck, IconNext } from "./icons";

const STEPS = ["/onboarding/timezone", "/onboarding/sports", "/onboarding/teams"];

/** Шапка шага. В режиме редактирования профиля — кнопка назад вместо подписи. */
export function StepHeader({ step }: { step: 1 | 2 | 3 }) {
  const { profile, m } = useApp();
  const editing = profile.onboarded;
  return (
    <div className="topbar">
      <Counter main={m.onboarding.step(step)} rest="/03" total={3} on={step} />
      {editing ? (
        <BackButton href="/profile" />
      ) : step === 1 ? (
        <span className="topbar-note">{m.onboarding.setup}</span>
      ) : (
        <BackButton href={STEPS[step - 2]} />
      )}
    </div>
  );
}

export function StepFooter({
  step,
  disabled,
  children,
}: {
  step: 1 | 2 | 3;
  disabled?: boolean;
  children?: React.ReactNode;
}) {
  const { profile, update, m } = useApp();
  const router = useRouter();
  const editing = profile.onboarded;
  const last = step === 3;

  const onClick = () => {
    haptic(last || editing ? "success" : "light");
    if (editing) return router.push("/profile");
    if (last) {
      update({ onboarded: true });
      return router.replace("/");
    }
    router.push(STEPS[step]);
  };

  return (
    <div className="bottom sticky">
      {children}
      <button type="button" className="btn-primary" disabled={disabled} onClick={onClick}>
        {editing ? m.onboarding.save : last ? m.onboarding.done : m.onboarding.next}
        {editing || last ? <IconCheck /> : <IconNext />}
      </button>
    </div>
  );
}

/** Пока профиль из localStorage не прочитан, ничего не рисуем — чтобы не мигали дефолты. */
export function WhenReady({ children }: { children: React.ReactNode }) {
  const { ready } = useApp();
  return ready ? <>{children}</> : <main className="screen" />;
}
