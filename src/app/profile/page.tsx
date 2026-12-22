"use client";

import Link from "next/link";
import { useApp } from "@/lib/store";
import { REMINDER_LEADS, SPORTS } from "@/lib/catalog";
import { LANGS } from "@/lib/i18n";
import { offsetLabel } from "@/lib/time";
import { DARK_FROM, DARK_TO, THEME_PREFS } from "@/lib/theme";
import { Avatar, BackButton, Guard, Logo, Switch } from "@/components/ui";
import { IconChevron, IconEdit, IconGlobe, IconPlus } from "@/components/icons";
import type { Profile as ProfileT, Team } from "@/lib/types";

const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;
const DIGEST_TIMES = ["07:00", "08:00", "09:00", "10:00", "12:00", "18:00"];

/** Избранное вперемешку по дисциплинам: первый из каждой, затем второй… — чтобы в первых трёх было видно разнообразие */
function favourites(profile: ProfileT): Team[] {
  const bySport = SPORTS.filter((s) => profile.sports.includes(s.id)).map((s) =>
    profile.teams.map((id) => profile.teamCache[id]).filter((t): t is Team => !!t && t.sport === s.id),
  );
  const out: Team[] = [];
  for (let i = 0; bySport.some((l) => i < l.length); i++) for (const l of bySport) if (l[i]) out.push(l[i]);
  return out;
}

function Profile() {
  const { profile, update, reset, now, user, profileStore, m } = useApp();
  // «Без спойлеров» — это showScores: false (скрывает счёт и выключает итоги от бота)
  const noSpoilers = !profile.showScores;
  const picks = favourites(profile);
  const shown = picks.slice(0, 3);
  const more = picks.length - shown.length;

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
              {shown.map((t) => <Logo key={t.id} p={t} size={30} />)}
              {more > 0 && <span className="logo logo-more" aria-hidden="true">+{more}</span>}
            </span>
            <span className="main">
              <b>
                {shown.length ? shown.map((t) => t.name).join(", ") : m.profile.noTeams}
                {more > 0 && <span className="muted"> +{more}</span>}
              </b>
              {profile.sports.includes("f1") && profile.f1All && <small>{m.profile.f1All}</small>}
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
              <b>{m.profile.resultNotify}</b>
              <small>{noSpoilers ? m.profile.resultNotifyOff : m.profile.resultNotifySub}</small>
            </span>
            {/* Без спойлеров бот итоги не присылает — переключатель неактивен */}
            <Switch
              label={m.profile.resultNotify}
              checked={profile.resultNotify && !noSpoilers}
              disabled={noSpoilers}
              onChange={(v) => update({ resultNotify: v })}
            />
          </div>
        </div>
      </div>

      <div className="section">
        <span className="label">{m.profile.viewing}</span>
        <div className="list">
          <div className="list-row">
            <span className="main">
              <b>{m.profile.noSpoilers}</b>
              <small>{m.profile.noSpoilersSub}</small>
            </span>
            <Switch label={m.profile.noSpoilers} checked={noSpoilers} onChange={(v) => update({ showScores: !v })} />
          </div>
        </div>
      </div>

      <div className="section">
        <span className="label">{m.profile.theme}</span>
        <div className="chips" role="radiogroup" aria-label={m.profile.theme}>
          {THEME_PREFS.map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              className="chip"
              aria-pressed={profile.theme === t}
              aria-checked={profile.theme === t}
              onClick={() => update({ theme: t })}
            >
              {m.profile.themeOpt[t]}
            </button>
          ))}
        </div>
        <p className="note">
          {profile.theme === "auto" ? m.profile.themeSub.auto(hh(DARK_FROM), hh(DARK_TO)) : m.profile.themeSub[profile.theme]}
        </p>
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

      {/* После сброса на онбординг переводит Guard. Без перезагрузки страницы: она могла бы
          прочитать с сервера старый профиль раньше, чем туда сохранится сброшенный */}
      <p className="dev-bar">
        {profileStore === "server" ? m.profile.storeServer : m.profile.storeLocal}
        <button type="button" onClick={reset}>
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
