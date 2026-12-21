/**
 * Тема оформления: всегда светлая, всегда тёмная или по времени суток.
 * «По времени суток» — тёмная с DARK_FROM до DARK_TO по часовому поясу профиля.
 */
export type ThemePref = "light" | "dark" | "auto";
export type Theme = "light" | "dark";

export const THEME_PREFS: ThemePref[] = ["light", "dark", "auto"];
export const isThemePref = (v: unknown): v is ThemePref => v === "light" || v === "dark" || v === "auto";

/** Тёмная тема в режиме «по времени суток»: с 20:00 до 08:00 */
export const DARK_FROM = 20;
export const DARK_TO = 8;

/** Цвет фона темы — для шапки и нижней панели Telegram и meta theme-color (совпадает с --bg в globals.css) */
export const THEME_BG: Record<Theme, string> = { light: "#EAE8E4", dark: "#121211" };

function hourIn(tz: string, now: Date): number {
  try {
    return Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hourCycle: "h23" }).format(now));
  } catch {
    return now.getHours();
  }
}

export function resolveTheme(pref: ThemePref, tz: string, now = new Date()): Theme {
  if (pref !== "auto") return pref;
  const h = hourIn(tz, now);
  return h >= DARK_FROM || h < DARK_TO ? "dark" : "light";
}

/**
 * Скрипт в <head>: ставит тему до первой отрисовки по сохранённому в браузере профилю,
 * чтобы тёмная тема не мигала светлой при открытии. Логика повторяет resolveTheme.
 */
export const THEME_BOOT_SCRIPT = `(function(){try{
var p=JSON.parse(localStorage.getItem("aconite.profile.v1")||"{}"),t=p.theme;
if(t==="auto"){var h=+new Intl.DateTimeFormat("en-GB",{timeZone:p.tz||undefined,hour:"2-digit",hourCycle:"h23"}).format(new Date());t=h>=${DARK_FROM}||h<${DARK_TO}?"dark":"light";}
if(t==="dark")document.documentElement.dataset.theme="dark";
}catch(e){}})();`;
