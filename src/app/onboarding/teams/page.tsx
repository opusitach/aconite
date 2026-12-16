"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/lib/store";
import { SPORTS } from "@/lib/catalog";
import { f1Drivers, f1Teams } from "@/lib/f1-grid";
import { haptic } from "@/lib/telegram";
import type { Team } from "@/lib/types";
import { StepFooter, StepHeader, WhenReady } from "@/components/onboarding";
import { Logo, Switch } from "@/components/ui";
import { IconCheck, IconPlus, IconSearch, SportIcon } from "@/components/icons";

/** Сколько команд показывать в дисциплине без поиска / по поиску (в лиге — все, ЛЧ это 36 клубов) */
const LIMIT = 20;
const LEAGUE_LIMIT = 40;

/** Каталог команд с сервера с поиском (запрос уходит через 250 мс после ввода). */
function useTeamCatalog(sportIds: string[], query: string, league: string, lang: string) {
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
      const params = new URLSearchParams({ sports: key, q: query, limit: String(league ? LEAGUE_LIMIT : LIMIT), league, lang });
      fetch(`/api/teams?${params}`, { signal: ctrl.signal })
        .then((r) => r.json())
        .then((d: { teams: Team[] }) => setTeams(d.teams))
        .catch((e) => e.name !== "AbortError" && setTeams([]))
        .finally(() => !ctrl.signal.aborted && setLoading(false));
    }, query ? 250 : 0);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [key, query, league, lang]);
  return { teams, loading };
}

function TeamsStep() {
  const { profile, update, m, lang } = useApp();
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();

  const sports = SPORTS.filter((s) => s.available && profile.sports.includes(s.id));
  // Вкладка лиги (сейчас лиги есть только у футбола). Поиск идёт по всем лигам сразу.
  const leagues = sports.find((s) => s.leagues?.length)?.leagues ?? [];
  const [leagueTab, setLeagueTab] = useState(leagues[0] ?? "");
  const [f1Tab, setF1Tab] = useState<"drivers" | "teams">("drivers");
  const league = query ? "" : leagueTab;
  const { teams: catalog, loading } = useTeamCatalog(
    sports.filter((s) => !s.wholeSeason).map((s) => s.id),
    query,
    league,
    lang,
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

  const teamRow = (t: Team) => {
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
          aria-label={on ? m.onboarding.remove(t.name) : m.onboarding.add(t.name)}
          onClick={() => toggle(t)}
        >
          {on ? <IconCheck /> : <IconPlus />}
        </button>
      </div>
    );
  };

  return (
    <main className="screen">
      <StepHeader step={3} />
      <div className="hero">
        <h1 className="h1 sm">{m.onboarding.teamsTitle}</h1>
        <p className="sub">{m.onboarding.teamsSub}</p>
      </div>

      <div className="search">
        <IconSearch />
        <input type="search" aria-label={m.onboarding.teamSearch} placeholder={m.onboarding.teamSearch} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {sports.map((s) => {
        if (s.wholeSeason) {
          // Пилоты и команды F1 — встроенный состав, ищем по нему прямо здесь
          const sportHit = !query || m.sports[s.id].name.toLowerCase().includes(query);
          // Пилоты и команды нужны, только если следишь не за всем чемпионатом
          const picking = !profile.f1All;
          const pool = !picking ? [] : query ? [...f1Drivers(lang), ...f1Teams(lang)] : f1Tab === "drivers" ? f1Drivers(lang) : f1Teams(lang);
          const found = pool.filter(
            (t) => !query || sportHit || t.name.toLowerCase().includes(query) || t.league.toLowerCase().includes(query) || t.short === query,
          );
          if (query && !sportHit && !found.length) return null;
          return (
            <div key={s.id} className="section">
              <span className="label">{m.sports[s.id].name}</span>
              {sportHit && (
                <div className="list">
                  <div className="list-row">
                    <span className="sport-badge" style={{ width: 34, height: 34 }}><SportIcon sport={s.id} size={18} /></span>
                    <span className="main">
                      <b>{m.onboarding.wholeSeason}</b>
                      <small>{m.onboarding.wholeSeasonSub}</small>
                    </span>
                    <Switch label={m.onboarding.wholeSeasonF1} checked={profile.f1All} onChange={(v) => update({ f1All: v })} />
                  </div>
                </div>
              )}
              {picking && !query && (
                <>
                  <p className="note">{m.onboarding.f1PickHint}</p>
                  <div className="chips league-tabs" role="tablist" aria-label={m.onboarding.f1Tabs}>
                    {(["drivers", "teams"] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        role="tab"
                        className="chip"
                        aria-pressed={f1Tab === tab}
                        aria-selected={f1Tab === tab}
                        onClick={() => setF1Tab(tab)}
                      >
                        {tab === "drivers" ? m.onboarding.f1Drivers : m.onboarding.f1Teams}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {found.length > 0 && <div className="list">{found.map(teamRow)}</div>}
            </div>
          );
        }
        const teams = teamsFor(s.id);
        const tabs = s.leagues?.length && !query ? (
          <div className="chips league-tabs" role="tablist" aria-label={m.onboarding.leaguesOf(m.sports[s.id].name)}>
            {s.leagues.map((l) => (
              <button
                key={l}
                type="button"
                role="tab"
                className="chip"
                aria-pressed={leagueTab === l}
                aria-selected={leagueTab === l}
                onClick={() => setLeagueTab(l)}
              >
                {m.leagues[l] ?? l}
              </button>
            ))}
          </div>
        ) : null;
        if (!teams.length) {
          if (loading || !query) return null;
          return (
            <div key={s.id} className="section">
              <span className="label">{m.sports[s.id].name}</span>
              <p className="sub">{m.onboarding.nothingFound}</p>
            </div>
          );
        }
        return (
          <div key={s.id} className="section">
            <span className="label">{m.sports[s.id].name}</span>
            {tabs}
            <div className="list">{teams.map(teamRow)}</div>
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
