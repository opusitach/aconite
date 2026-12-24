"use client";

/**
 * Статистика для владельца бота. Открывается кнопкой под командой /stats, из приложения сюда ссылок нет.
 * Цифры отдаёт /api/stats, и только владельцу. Только на русском: других читателей у страницы нет.
 */
import { useCallback, useEffect, useState } from "react";
import { BackButton, LoadError } from "@/components/ui";
import { sportById } from "@/lib/catalog";
import type { Stats } from "@/lib/stats";
import { getWebApp, haptic } from "@/lib/telegram";
import { formatDayMonth, pluralRu } from "@/lib/time";
import css from "./stats.module.css";

const people = (n: number) => `${n} ${pluralRu(n, "человек", "человека", "человек")}`;
const percent = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);

function Tile({ label, value, note }: { label: string; value: React.ReactNode; note: string }) {
  return (
    <div className={css.card}>
      <span className={css.name}>{label}</span>
      <span className={`num ${css.big}`}>{value}</span>
      <span className={css.note}>{note}</span>
    </div>
  );
}

/** Столбик — день. Нажатие показывает его число; сначала выбран сегодняшний */
function Visits({ stats }: { stats: Stats }) {
  const [picked, setPicked] = useState(stats.today);
  const max = Math.max(1, ...stats.days.map((d) => d.people ?? 0));
  const day = stats.days.find((d) => d.day === picked)!;
  const label = (key: string) => (key === stats.today ? "Сегодня" : formatDayMonth(key));
  const text = (n: number | null) => (n === null ? "не считали" : people(n));
  return (
    <div className={css.card}>
      <p className={css.picked} aria-live="polite">
        <span className={css.name}>{label(day.day)}</span>
        <b>{text(day.people)}</b>
      </p>
      <div className={css.bars}>
        {stats.days.map((d, i) => (
          <button
            key={d.day}
            type="button"
            className={css.bar}
            aria-pressed={d.day === picked}
            aria-label={`${label(d.day)}: ${text(d.people)}`}
            onClick={() => {
              haptic();
              setPicked(d.day);
            }}
          >
            <span
              className={d.people ? css.fill : css.none}
              style={{ "--i": i, height: d.people ? `${Math.max(4, (d.people / max) * 100)}%` : undefined } as React.CSSProperties}
            />
          </button>
        ))}
      </div>
      <p className={css.axis} aria-hidden="true">
        <span>{formatDayMonth(stats.days[0].day)}</span>
        <span>Сегодня</span>
      </p>
      {stats.since > stats.days[0].day && <p className={css.note}>Посещения считаются с {formatDayMonth(stats.since)}</p>}
    </div>
  );
}

function Numbers({ stats }: { stats: Stats }) {
  return (
    <>
      <div className={css.pair}>
        <Tile label="Всего людей" value={stats.total} note={`+${stats.newWeek} за неделю`} />
        <Tile label="Заходили сегодня" value={stats.visitedToday} note={`${stats.visitedWeek} за неделю`} />
      </div>

      <section className="section">
        <h2 className={`label ${css.h}`}>Посещения</h2>
        <Visits stats={stats} />
      </section>

      <section className="section">
        <h2 className={`label ${css.h}`}>Дисциплины</h2>
        <div className={css.card}>
          {stats.sports.map((s) => (
            <div key={s.id} className={css.sport}>
              <span>{sportById(s.id).name}</span>
              <span className={css.value}>
                {s.people} <span className={css.name}>· {percent(s.people, stats.onboarded)}%</span>
              </span>
              <span className={css.track} aria-hidden="true">
                <span style={{ width: `${percent(s.people, stats.onboarded)}%` }} />
              </span>
            </div>
          ))}
        </div>
      </section>

      {stats.teams.length > 0 && (
        <section className="section">
          <h2 className={`label ${css.h}`}>Популярные команды</h2>
          <div className="list">
            {stats.teams.map((t) => (
              <div key={t.id} className="kv">
                <b className={css.team}>{t.name}</b>
                <span>{t.people}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className={css.pair}>
        <Tile label="Прошли настройку" value={`${percent(stats.onboarded, stats.total)}%`} note={`${stats.onboarded} из ${stats.total}`} />
        <Tile label="Заблокировали бота" value={stats.blocked} note={`${percent(stats.blocked, stats.total)}% от всех`} />
      </div>
    </>
  );
}

export default function Page() {
  const [stats, setStats] = useState<Stats>();
  const [problem, setProblem] = useState<"denied" | "failed">();

  const load = useCallback(async () => {
    setProblem(undefined);
    try {
      const res = await fetch("/api/stats", { headers: { authorization: `tma ${getWebApp()?.initData ?? ""}` } });
      if (res.status === 401 || res.status === 403) setProblem("denied");
      else if (res.ok) setStats((await res.json()) as Stats);
      else setProblem("failed");
    } catch {
      setProblem("failed");
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <main className="screen">
      <div className="topbar">
        <BackButton href="/" />
      </div>
      <h1 className="h1 sm">Статистика</h1>
      {stats ? (
        <Numbers stats={stats} />
      ) : problem === "failed" ? (
        <LoadError onRetry={load} />
      ) : problem === "denied" ? (
        <div className="empty" role="alert">
          <b>Страница закрыта</b>
          <span className="sub">Статистику видит только владелец бота. Если это ты, открой её заново командой /stats.</span>
        </div>
      ) : (
        <>
          <div className="skeleton" style={{ height: 112 }} />
          <div className="skeleton" style={{ height: 200 }} />
        </>
      )}
    </main>
  );
}
