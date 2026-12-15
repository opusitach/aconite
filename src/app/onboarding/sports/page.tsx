"use client";

import { useApp } from "@/lib/store";
import { SPORTS } from "@/lib/catalog";
import { pluralRu } from "@/lib/time";
import { haptic } from "@/lib/telegram";
import { StepFooter, StepHeader, WhenReady } from "@/components/onboarding";
import { IconCheck, SportIcon } from "@/components/icons";
import type { SportId } from "@/lib/types";

function SportsStep() {
  const { profile, update } = useApp();
  const toggle = (id: SportId) => {
    haptic();
    update((p) => ({ sports: p.sports.includes(id) ? p.sports.filter((s) => s !== id) : [...p.sports, id] }));
  };
  const n = profile.sports.length;
  const soon = SPORTS.filter((s) => !s.available).length;

  return (
    <main className="screen">
      <StepHeader step={2} />
      <div className="hero">
        <h1 className="h1 sm">Дисциплины</h1>
        <p className="sub">Выбери, за чем следишь. Поменять можно в профиле в любой момент.</p>
      </div>

      <div className="tiles">
        {SPORTS.map((s) => {
          const on = profile.sports.includes(s.id);
          return (
            <button
              key={s.id}
              type="button"
              className="tile"
              aria-pressed={s.available ? on : undefined}
              disabled={!s.available}
              onClick={() => toggle(s.id)}
            >
              <span className="tile-top">
                <SportIcon sport={s.id} />
                {!s.available ? (
                  <span className="soon">СКОРО</span>
                ) : on ? (
                  <span className="check on"><IconCheck size={14} /></span>
                ) : (
                  <span className="check off" />
                )}
              </span>
              <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <span className="tile-name">{s.name}</span>
                <span className="tile-hint">{s.hint}</span>
              </span>
            </button>
          );
        })}
      </div>

      <StepFooter step={2} disabled={n === 0}>
        <p style={{ margin: 0, display: "flex", justifyContent: "space-between", fontSize: 13, color: "var(--muted)" }}>
          <span>
            Выбрано: {n} {pluralRu(n, "дисциплина", "дисциплины", "дисциплин")}
          </span>
          <span>Ещё {soon} — скоро</span>
        </p>
      </StepFooter>
    </main>
  );
}

export default function Page() {
  return (
    <WhenReady>
      <SportsStep />
    </WhenReady>
  );
}
