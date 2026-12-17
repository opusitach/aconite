"use client";

import Link from "next/link";
import { useApp } from "@/lib/store";
import { REMINDER_LEADS, SPORTS } from "@/lib/catalog";
import { LANGS } from "@/lib/i18n";
import { isF1Pick } from "@/lib/f1-grid";
import { offsetLabel } from "@/lib/time";
import { Avatar, BackButton, Guard, Logo, Switch } from "@/components/ui";
import { IconChevron, IconEdit, IconGlobe, IconPlus } from "@/components/icons";

const DIGEST_TIMES = ["07:00", "08:00", "09:00", "10:00", "12:00", "18:00"];

function Profile() {
  const { profile, update, reset, now, user, profileStore, m } = useApp();
  const teams = profile.teams.map((id) => profile.teamCache[id]).filter((t) => t && profile.sports.includes(t.sport));
  // Клубы и киберспорт — основной строкой, пилоты и команды F1 — подписью (или основной, если кроме них ничего)
  const clubs = teams.filter((t) => !isF1Pick(t!.id));
  const f1Names = teams.filter((t) => isF1Pick(t!.id)).map((t) => t!.name);

  return (
    <main className="screen">
      <div className="topbar">
        <BackButton href="/" />
        <Avatar asLink={false} />
      </div>

      <div className="hero">
        <h1 className="h1 sm">{m.profile.title}</h1>
        <p className="sub">{m.profile.sub(user?.first_name)}</p>
      </div>

      <div className="section">
        <span className="label">{m.common.tz}</span>
        <div className="list">
          <div className="list-row">
            <span className="sport-badge" style={{ width: 34, height: 34, borderRadius: 10 }}><IconGlobe size={18} /></span>
            <span className="main">
              <b>{profile.tz} · {offsetLabel(profile.tz, now)}</b>
              <small>{profile.tzAuto ? m.profile.tzAuto : m.profile.tzManual}</small>
            </span>
            <Link href="/onboarding/timezone" className="btn-icon" style={{ border: 0, color: "var(--muted)" }} aria-label={m.profile.tzEdit}>
              <IconEdit />
            </Link>
          </div>
        </div>
      </div>

      <div className="section">
        <span className="label">{m.profile.sports}</span>
        <div className="chips">
          {SPORTS.filter((s) => profile.sports.includes(s.id)).map((s) => (
            <span key={s.id} className="pill">{m.sports[s.id].name}</span>
          ))}
          <Link href="/onboarding/sports" className="pill add"><IconPlus size={16} />{m.profile.edit}</Link>
        </div>
      </div>

      <div className="section">
        <span className="label">{m.profile.teams}</span>
        <Link href="/onboarding/teams" className="list">
          <span className="list-row" style={{ paddingRight: 14 }}>
            <span className="logos">
              {teams.slice(0, 3).map((t, i) => (
                <span key={t!.id} style={{ marginLeft: i ? -10 : 0 }}><Logo p={t!} size={30} /></span>
              ))}
            </span>
            <span className="main">
              <b>{clubs.length ? clubs.map((t) => t!.name).join(", ") : f1Names.length ? f1Names.join(", ") : m.profile.noTeams}</b>
              {profile.sports.includes("f1") && profile.f1All && <small>{m.profile.f1All}</small>}
              {clubs.length > 0 && f1Names.length > 0 && <small>{m.profile.f1Picks(f1Names.join(", "))}</small>}
            </span>
            <span className="muted"><IconChevron /></span>
          </span>
        </Link>
      </div>

      <div className="section">
        <span className="label">{m.profile.notifications}</span>
        <div className="list">
          <div className="list-row">
            <span className="main">
              <b>{m.profile.digest}</b>
              <small>{m.profile.digestSub(profile.digest.time)}</small>
            </span>
            <Switch label={m.profile.digest} checked={profile.digest.enabled} onChange={(v) => update((p) => ({ digest: { ...p.digest, enabled: v } }))} />
          </div>
          {profile.digest.enabled && (
            <div className="list-row" style={{ minHeight: 52, paddingRight: 14 }}>
              <span className="main"><small>{m.profile.digestTime}</small></span>
              <select
                className="digest-time"
                aria-label={m.profile.digestTime}
                value={profile.digest.time}
                onChange={(ev) => update((p) => ({ digest: { ...p.digest, time: ev.target.value } }))}
              >
                {DIGEST_TIMES.map((t) => <option key={t}>{t}</option>)}
              </select>
            </div>
          )}
          <div className="list-row">
            <span className="main">
              <b>{m.profile.reminders}</b>
              <small>{profile.reminders.lead === "morning" ? m.profile.remindersMorning : m.profile.remindersLead(m.leadLabel[profile.reminders.lead])}</small>
            </span>
            <Switch label={m.profile.reminders} checked={profile.reminders.enabled} onChange={(v) => update((p) => ({ reminders: { ...p.reminders, enabled: v } }))} />
          </div>
          {profile.reminders.enabled && (
            <div className="list-row" style={{ minHeight: 52, paddingRight: 14 }}>
              <span className="main"><small>{m.profile.remindersDefault}</small></span>
              <select
                className="digest-time"
                aria-label={m.profile.whenRemind}
                value={profile.reminders.lead}
                onChange={(ev) => update((p) => ({ reminders: { ...p.reminders, lead: ev.target.value as typeof p.reminders.lead } }))}
              >
                {REMINDER_LEADS.map((r) => (
                  <option key={r.id} value={r.id}>{m.leadLabel[r.id]}</option>
                ))}
              </select>
            </div>
          )}
          <div className="list-row">
            <span className="main">
              <b>{m.profile.weekend}</b>
              <small>{m.profile.weekendSub}</small>
            </span>
            <Switch label={m.profile.weekend} checked={profile.weekendAnnounce} onChange={(v) => update({ weekendAnnounce: v })} />
          </div>
          <div className="list-row">
            <span className="main">
              <b>{m.profile.resultNotify}</b>
              <small>{m.profile.resultNotifySub}</small>
            </span>
            <Switch label={m.profile.resultNotify} checked={profile.resultNotify} onChange={(v) => update({ resultNotify: v })} />
          </div>
        </div>
      </div>

      <div className="section">
        <span className="label">{m.profile.scores}</span>
        <div className="list">
          <div className="list-row">
            <span className="main">
              <b>{m.profile.showScores}</b>
              <small>{m.profile.showScoresSub}</small>
            </span>
            <Switch label={m.profile.showScores} checked={profile.showScores} onChange={(v) => update({ showScores: v })} />
          </div>
        </div>
      </div>

      <div className="section">
        <span className="label">{m.profile.language}</span>
        <div className="chips" role="radiogroup" aria-label={m.profile.language}>
          {LANGS.map((l) => (
            <button
              key={l.id}
              type="button"
              role="radio"
              className="chip"
              aria-pressed={profile.lang === l.id}
              aria-checked={profile.lang === l.id}
              onClick={() => update({ lang: l.id })}
            >
              {l.label}
            </button>
          ))}
        </div>
      </div>

      <p className="dev-bar">
        {profileStore === "server" ? m.profile.storeServer : m.profile.storeLocal}
        <button type="button" onClick={() => { localStorage.clear(); reset(); location.href = "/onboarding/timezone"; }}>
          {m.profile.resetOnboarding}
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
