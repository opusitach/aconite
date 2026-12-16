"use client";

import Link from "next/link";
import { useApp } from "@/lib/store";
import { REMINDER_LEADS, SPORTS } from "@/lib/catalog";
import { offsetLabel } from "@/lib/time";
import { Avatar, BackButton, Guard, Logo, Switch } from "@/components/ui";
import { IconChevron, IconEdit, IconGlobe, IconPlus } from "@/components/icons";

const DIGEST_TIMES = ["07:00", "08:00", "09:00", "10:00", "12:00", "18:00"];

function Profile() {
  const { profile, update, reset, now, user, profileStore } = useApp();
  const teams = profile.teams.map((id) => profile.teamCache[id]).filter((t) => t && profile.sports.includes(t.sport));
  const leadLabel = REMINDER_LEADS.find((r) => r.id === profile.reminders.lead)!;

  return (
    <main className="screen">
      <div className="topbar">
        <BackButton href="/" />
        <Avatar asLink={false} />
      </div>

      <div className="hero">
        <h1 className="h1 sm">Профиль</h1>
        <p className="sub">
          {user ? `${user.first_name}, настройки` : "Настройки"} применяются ко всем экранам и уведомлениям.
        </p>
      </div>

      <div className="section">
        <span className="label">Часовой пояс</span>
        <div className="list">
          <div className="list-row">
            <span className="sport-badge" style={{ width: 34, height: 34, borderRadius: 10 }}><IconGlobe size={18} /></span>
            <span className="main">
              <b>{profile.tz} · {offsetLabel(profile.tz, now)}</b>
              <small>{profile.tzAuto ? "Определён по устройству" : "Выбран вручную"}</small>
            </span>
            <Link href="/onboarding/timezone" className="btn-icon" style={{ border: 0, color: "var(--muted)" }} aria-label="Изменить часовой пояс">
              <IconEdit />
            </Link>
          </div>
        </div>
      </div>

      <div className="section">
        <span className="label">Дисциплины</span>
        <div className="chips">
          {SPORTS.filter((s) => profile.sports.includes(s.id)).map((s) => (
            <span key={s.id} className="pill">{s.name}</span>
          ))}
          <Link href="/onboarding/sports" className="pill add"><IconPlus size={16} />Изменить</Link>
        </div>
      </div>

      <div className="section">
        <span className="label">Команды</span>
        <Link href="/onboarding/teams" className="list">
          <span className="list-row" style={{ paddingRight: 14 }}>
            <span className="logos">
              {teams.slice(0, 3).map((t, i) => (
                <span key={t!.id} style={{ marginLeft: i ? -10 : 0 }}><Logo p={t!} size={30} /></span>
              ))}
            </span>
            <span className="main">
              <b>{teams.length ? teams.map((t) => t!.name).join(", ") : "Команды не выбраны"}</b>
              {profile.sports.includes("f1") && profile.f1All && <small>+ Формула 1 целиком</small>}
            </span>
            <span className="muted"><IconChevron /></span>
          </span>
        </Link>
      </div>

      <div className="section">
        <span className="label">Уведомления в Telegram</span>
        <div className="list">
          <div className="list-row">
            <span className="main">
              <b>Дайджест «что сегодня»</b>
              <small>Каждый день в {profile.digest.time} по твоему времени</small>
            </span>
            <Switch label="Дайджест" checked={profile.digest.enabled} onChange={(v) => update((p) => ({ digest: { ...p.digest, enabled: v } }))} />
          </div>
          {profile.digest.enabled && (
            <div className="list-row" style={{ minHeight: 52, paddingRight: 14 }}>
              <span className="main"><small>Время дайджеста</small></span>
              <select
                className="digest-time"
                aria-label="Время дайджеста"
                value={profile.digest.time}
                onChange={(ev) => update((p) => ({ digest: { ...p.digest, time: ev.target.value } }))}
              >
                {DIGEST_TIMES.map((t) => <option key={t}>{t}</option>)}
              </select>
            </div>
          )}
          <div className="list-row">
            <span className="main">
              <b>Напоминания</b>
              <small>{profile.reminders.lead === "morning" ? "Утром в день события" : `${leadLabel.label} до начала события`}</small>
            </span>
            <Switch label="Напоминания" checked={profile.reminders.enabled} onChange={(v) => update((p) => ({ reminders: { ...p.reminders, enabled: v } }))} />
          </div>
          {profile.reminders.enabled && (
            <div className="list-row" style={{ minHeight: 52, paddingRight: 14 }}>
              <span className="main"><small>По умолчанию для всех событий</small></span>
              <select
                className="digest-time"
                aria-label="Когда напоминать"
                value={profile.reminders.lead}
                onChange={(ev) => update((p) => ({ reminders: { ...p.reminders, lead: ev.target.value as typeof p.reminders.lead } }))}
              >
                {REMINDER_LEADS.map((r) => (
                  <option key={r.id} value={r.id}>{r.label}</option>
                ))}
              </select>
            </div>
          )}
          <div className="list-row">
            <span className="main">
              <b>Анонс выходных</b>
              <small>Пятница, 18:00</small>
            </span>
            <Switch label="Анонс выходных" checked={profile.weekendAnnounce} onChange={(v) => update({ weekendAnnounce: v })} />
          </div>
        </div>
      </div>

      <p className="dev-bar">
        {profileStore === "server" ? "Профиль сохранён в твоём Telegram-аккаунте" : "Профиль хранится только в этом браузере"}
        <button type="button" onClick={() => { localStorage.clear(); reset(); location.href = "/onboarding/timezone"; }}>
          сбросить онбординг
        </button>
      </p>
    </main>
  );
}

export default function Page() {
  return (
    <Guard>
      <Profile />
    </Guard>
  );
}
