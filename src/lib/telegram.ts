"use client";

/** Минимальные типы Telegram WebApp API, которые нужны приложению. */
export interface TelegramUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  photo_url?: string;
}

interface BottomButtonLike {
  show(): void;
  hide(): void;
  onClick(cb: () => void): void;
  offClick(cb: () => void): void;
}

export interface TelegramWebApp {
  initData: string;
  initDataUnsafe: { user?: TelegramUser; start_param?: string };
  version: string;
  platform: string;
  colorScheme: "light" | "dark";
  ready(): void;
  expand(): void;
  isVersionAtLeast(v: string): boolean;
  setHeaderColor(color: string): void;
  setBackgroundColor(color: string): void;
  setBottomBarColor?(color: string): void;
  disableVerticalSwipes?(): void;
  openLink(url: string, opts?: { try_instant_view?: boolean; /** Название браузера, например google-chrome; нет такого — откроется обычный */ try_browser?: string }): void;
  downloadFile?(params: { url: string; file_name: string }, cb?: (ok: boolean) => void): void;
  BackButton: BottomButtonLike & { isVisible: boolean };
  HapticFeedback: {
    impactOccurred(style: "light" | "medium" | "heavy" | "rigid" | "soft"): void;
    selectionChanged(): void;
    notificationOccurred(type: "error" | "success" | "warning"): void;
  };
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

export function getWebApp(): TelegramWebApp | undefined {
  if (typeof window === "undefined") return undefined;
  const wa = window.Telegram?.WebApp;
  // Скрипт телеграма есть и в обычном браузере, но initData там пустой.
  return wa && wa.initData ? wa : undefined;
}

export function haptic(kind: "select" | "light" | "success" = "select") {
  const hf = getWebApp()?.HapticFeedback;
  if (!hf) return;
  if (kind === "select") hf.selectionChanged();
  else if (kind === "light") hf.impactOccurred("light");
  else hf.notificationOccurred("success");
}
