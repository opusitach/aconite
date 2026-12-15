"use client";

import { useState } from "react";
import { useApp } from "@/lib/store";
import { SPORTS, TEAMS } from "@/lib/catalog";
import { haptic } from "@/lib/telegram";
import { StepFooter, StepHeader, WhenReady } from "@/components/onboarding";
import { Logo, Switch } from "@/components/ui";
import { IconCheck, IconPlus, IconSearch, SportIcon } from "@/components/icons";

function TeamsStep() {
  const { profile, update } = useApp();
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();

  const toggle = (id: string) => {
    haptic("light");
    update((p) => ({ teams: p.teams.includes(id) ? p.teams.filter((t) => t !== id) : [...p.teams, id] }));
  };

  const sports = SPORTS.filter((s) => s.available && profile.sports.includes(s.id));

  return (
    <main className="screen">
      <StepHeader step={3} />
      <div className="hero">
        <h1 className="h1 sm">Команды</h1>
        <p className="sub">В расписание попадут только матчи этих команд.</p>
      </div>

      <div className="search">
        <IconSearch />
        <input type="search" aria-label="Найти команду" placeholder="Найти команду" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {sports.map((s) => {
        if (s.wholeSeason) {
          if (query && !s.name.toLowerCase().includes(query)) return null;
          return (
            <div key={s.id} className="section">
              <span className="label">{s.name}</span>
              <div className="list">
                <div className="list-row">
                  <span className="sport-badge" style={{ width: 34, height: 34 }}><SportIcon sport={s.id} size={18} /></span>
                  <span className="main">
                    <b>Весь чемпионат</b>
                    <small>Квалификации и гонки</small>
                  </span>
                  <Switch label="Весь чемпионат Формулы 1" checked={profile.f1All} onChange={(v) => update({ f1All: v })} />
                </div>
              </div>
            </div>
          );
        }
        const teams = TEAMS.filter((t) => t.sport === s.id && (!query || t.name.toLowerCase().includes(query)));
        if (!teams.length) return null;
        return (
          <div key={s.id} className="section">
            <span className="label">{s.name}</span>
            <div className="list">
              {teams.map((t) => {
                const on = profile.teams.includes(t.id);
                return (
                  <div key={t.id} className="list-row">
                    <Logo p={t} size={34} />
                    <span className="main">
                      <b>{t.name}</b>
                      <small>{t.league}</small>
                    </span>
                    <button
                      type="button"
                      className="toggle-team"
                      aria-pressed={on}
                      aria-label={`${on ? "Убрать" : "Добавить"} ${t.name}`}
                      onClick={() => toggle(t.id)}
                    >
                      {on ? <IconCheck /> : <IconPlus />}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

      <StepFooter step={3} />
    </main>
  );
}

export default function Page() {
  return (
    <WhenReady>
      <TeamsStep />
    </WhenReady>
  );
}
