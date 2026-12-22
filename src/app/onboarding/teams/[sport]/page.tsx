"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useApp } from "@/lib/store";
import { SPORTS, type SportInfo } from "@/lib/catalog";
import { f1Drivers, f1Teams, isF1Pick } from "@/lib/f1-grid";
import { haptic } from "@/lib/telegram";
import type { Team } from "@/lib/types";
import { StepFooter, StepHeader, WhenReady, pickSports, sportReady, teamsPath } from "@/components/onboarding";
import { LoadError, Logo, Switch } from "@/components/ui";
import { IconCheck, IconPlus, IconSearch, SportIcon } from "@/components/icons";

/** Сколько команд показывать без поиска / в лиге (ЛЧ — 36 клубов) */
const LIMIT = 20;
const LEAGUE_LIMIT = 40;

/** Каталог команд дисциплины с сервера с поиском (запрос уходит через 250 мс после ввода). */
function useTeamCatalog(sportId: string | null, query: string, league: string, lang: string) {
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  /** Растёт — кнопка «Повторить» */
  const [run, setRun] = useState(0);
  useEffect(() => {
    if (!sportId) {
      setTeams([]);
      setLoading(false);
      return;
    }
    const ctrl = new AbortController();
    setLoading(true);
    setFailed(false);
    const t = setTimeout(() => {
      const params = new URLSearchParams({ sports: sportId, q: query, limit: String(league ? LEAGUE_LIMIT : LIMIT), league, lang });
      fetch(`/api/teams?${params}`, { signal: ctrl.signal })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`teams: ${r.status}`))))
        .then((d: { teams: Team[] }) => setTeams(d.teams))
        .catch((e) => {
          if (e.name === "AbortError") return;
          setTeams([]);
          setFailed(true);
        })
        .finally(() => !ctrl.signal.aborted && setLoading(false));
    }, query ? 250 : 0);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [sportId, query, league, lang, run]);
  return { teams, loading, failed, retry: () => setRun((n) => n + 1) };
}

function SportStep({ sport }: { sport: SportInfo }) {
  const { profile, update, m, lang } = useApp();
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();
  const f1 = !!sport.wholeSeason;
  const leagues = sport.leagues ?? [];
  const [leagueTab, setLeagueTab] = useState(leagues[0] ?? "");
  const [f1Tab, setF1Tab] = useState<"drivers" | "teams">("drivers");
  const { teams: catalog, loading, failed, retry } = useTeamCatalog(f1 ? null : sport.id, query, query ? "" : leagueTab, lang);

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

  const picked = profile.teams.filter((id) => (f1 ? isF1Pick(id) : profile.teamCache[id]?.sport === sport.id));
  const ready = sportReady(profile, sport.id);

  /** Список: выбранные (подходящие под поиск) сверху, затем каталог */
  let rows: Team[];
  if (f1) {
    const pool = query ? [...f1Drivers(lang), ...f1Teams(lang)] : f1Tab === "drivers" ? f1Drivers(lang) : f1Teams(lang);
    rows = profile.f1All
      ? []
      : pool.filter((t) => !query || t.name.toLowerCase().includes(query) || t.league.toLowerCase().includes(query) || t.short.toLowerCase() === query);
  } else {
    const selected = picked
      .map((id) => profile.teamCache[id])
      .filter((t): t is Team => !!t && (!query || t.name.toLowerCase().includes(query)));
    const ids = new Set(selected.map((t) => t.id));
    rows = [...selected, ...catalog.filter((t) => !ids.has(t.id))];
  }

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

  const tabs = (items: { id: string; label: string }[], value: string, set: (v: string) => void, label: string) => (
    <div className="chips league-tabs" role="tablist" aria-label={label}>
      {items.map((t) => (
        <button key={t.id} type="button" role="tab" className="chip" aria-pressed={value === t.id} aria-selected={value === t.id} onClick={() => set(t.id)}>
          {t.label}
        </button>
      ))}
    </div>
  );

  // При редактировании профиля — быстрый переход между дисциплинами
  const others = profile.onboarded ? pickSports(profile) : [];

  return (
    <main className="screen">
      <StepHeader />
      {others.length > 1 && (
        <div className="chips league-tabs" aria-label={m.onboarding.sportsTitle}>
          {others.map((s) => (
            <Link key={s.id} href={teamsPath(s.id)} replace className="chip" aria-pressed={s.id === sport.id}>
              {m.sports[s.id].name}
            </Link>
          ))}
        </div>
      )}
      <div className="hero">
        <h1 className="h1 sm" style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span className="sport-badge" style={{ width: 40, height: 40 }}><SportIcon sport={sport.id} size={22} /></span>
          {m.sports[sport.id].name}
        </h1>
        <p className="sub">{f1 ? m.onboarding.f1Sub : m.onboarding.teamsSub}</p>
      </div>

      {f1 && (
        <div className="list">
          <div className="list-row">
            <span className="main">
              <b>{m.onboarding.wholeSeason}</b>
              <small>{m.onboarding.wholeSeasonSub}</small>
            </span>
            <Switch label={m.onboarding.wholeSeasonF1} checked={profile.f1All} onChange={(v) => update({ f1All: v })} />
          </div>
        </div>
      )}

      {(!f1 || !profile.f1All) && (
        <>
          {f1 && <p className="note">{m.onboarding.f1PickHint}</p>}
          <div className="search">
            <IconSearch />
            <input
              type="search"
              aria-label={f1 ? m.onboarding.f1Search : m.onboarding.teamSearch}
              placeholder={f1 ? m.onboarding.f1Search : m.onboarding.teamSearch}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          {!query && f1 &&
            tabs([{ id: "drivers", label: m.onboarding.f1Drivers }, { id: "teams", label: m.onboarding.f1Teams }], f1Tab, (v) => setF1Tab(v as typeof f1Tab), m.onboarding.f1Tabs)}
          {!query && !f1 && leagues.length > 0 &&
            tabs(leagues.map((l) => ({ id: l, label: m.leagues[l] ?? l })), leagueTab, setLeagueTab, m.onboarding.leaguesOf(m.sports[sport.id].name))}
          {rows.length > 0 ? (
            <div className="list">{rows.map(teamRow)}</div>
          ) : (
            !loading && !failed && query && <p className="sub">{m.onboarding.nothingFound}</p>
          )}
          {failed && <LoadError onRetry={retry} />}
        </>
      )}

      <StepFooter disabled={!ready}>
        <p style={{ margin: 0, fontSize: 13, color: ready ? "var(--muted)" : "var(--accent)" }}>
          {ready ? (f1 && profile.f1All ? "" : m.onboarding.picked(picked.length)) : f1 ? m.onboarding.f1PickOne : m.onboarding.pickOne}
        </p>
      </StepFooter>
    </main>
  );
}

function SportStepGate() {
  const { profile } = useApp();
  const router = useRouter();
  const { sport: id } = useParams<{ sport: string }>();
  const sport = SPORTS.find((s) => s.id === id && s.available && profile.sports.includes(s.id));
  // Дисциплина не выбрана (или адрес неверный) — на шаг выбора дисциплин
  useEffect(() => {
    if (!sport) router.replace("/onboarding/sports");
  }, [sport, router]);
  return sport ? <SportStep key={sport.id} sport={sport} /> : <main className="screen" />;
}

export default function Page() {
  return (
    <WhenReady>
      <SportStepGate />
    </WhenReady>
  );
}
