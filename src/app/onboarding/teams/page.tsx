"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/lib/store";
import { SPORTS } from "@/lib/catalog";
import { haptic } from "@/lib/telegram";
import type { Team } from "@/lib/types";
import { StepFooter, StepHeader, WhenReady } from "@/components/onboarding";
import { Logo, Switch } from "@/components/ui";
import { IconCheck, IconPlus, IconSearch, SportIcon } from "@/components/icons";

/** Сколько команд показывать в дисциплине без поиска / по поиску */
const LIMIT = 20;

/** Каталог команд с сервера с поиском (запрос уходит через 250 мс после ввода). */
function useTeamCatalog(sportIds: string[], query: string) {
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const key = sportIds.join(",");
  useEffect(() => {
    if (!key) {
      setTeams([]);
      setLoading(false);
      return;
    }
    const ctrl = new AbortController();
    setLoading(true);
    const t = setTimeout(() => {
      fetch(`/api/teams?sports=${key}&q=${encodeURIComponent(query)}&limit=${LIMIT}`, { signal: ctrl.signal })
        .then((r) => r.json())
        .then((d: { teams: Team[] }) => setTeams(d.teams))
        .catch((e) => e.name !== "AbortError" && setTeams([]))
        .finally(() => !ctrl.signal.aborted && setLoading(false));
    }, query ? 250 : 0);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [key, query]);
  return { teams, loading };
}

function TeamsStep() {
  const { profile, update } = useApp();
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();

  const sports = SPORTS.filter((s) => s.available && profile.sports.includes(s.id));
  const { teams: catalog, loading } = useTeamCatalog(
    sports.filter((s) => !s.wholeSeason).map((s) => s.id),
    query,
  );

  const toggle = (team: Team) => {
    haptic("light");
    update((p) => {
      const on = p.teams.includes(team.id);
      const teamCache = { ...p.teamCache };
      if (on) delete teamCache[team.id];
      else teamCache[team.id] = team;
      return { teams: on ? p.teams.filter((t) => t !== team.id) : [...p.teams, team.id], teamCache };
    });
  };

  /** Выбранные команды дисциплины (подходящие под поиск) сверху, затем каталог */
  const teamsFor = (sportId: string): Team[] => {
    const selected = profile.teams
      .map((id) => profile.teamCache[id])
      .filter((t): t is Team => !!t && t.sport === sportId && (!query || t.name.toLowerCase().includes(query)));
    const ids = new Set(selected.map((t) => t.id));
    return [...selected, ...catalog.filter((t) => t.sport === sportId && !ids.has(t.id))];
  };

  return (
    <main className="screen">
      <StepHeader step={3} />
      <div className="hero">
        <h1 className="h1 sm">Команды</h1>
        <p className="sub">В расписание попадут только матчи этих команд. Не выбрал ни одной в дисциплине — покажем все её матчи.</p>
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
        const teams = teamsFor(s.id);
        if (!teams.length) {
          if (loading || !query) return null;
          return (
            <div key={s.id} className="section">
              <span className="label">{s.name}</span>
              <p className="sub">Ничего не нашлось</p>
            </div>
          );
        }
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
                      onClick={() => toggle(t)}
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
