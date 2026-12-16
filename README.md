# Aconite — Telegram Mini App

Персональный спортивный календарь (футбол, F1, CS2…) внутри Telegram. Next.js 16 (App Router) + TypeScript + PostgreSQL. Реальные данные: Формула 1 (Jolpica-F1), футбол — АПЛ, Ла Лига, Бундеслига, Серия А, Лига 1, Лига чемпионов (football-data.org), CS2 и Dota 2 (PandaScore). Баскетбол и хоккей — «скоро» (нет источника). Дизайн — концепт «Pit Wall».

## Запуск

Нужны Node.js 22+ и Docker Desktop.

```bash
npm install
cp .env.example .env.local   # и заполнить токены
npm run db:up                # PostgreSQL в Docker (localhost:5432)
npm run db:migrate           # создать/обновить таблицы
npm run sync                 # разово забрать события из источников
npm run dev                  # http://localhost:3000
```

`npm run worker` — планировщик: обновляет каждый источник со своим интервалом — киберспорт раз в час, футбол раз в 3 часа, F1 раз в сутки (переопределяется `SYNC_ESPORTS_MIN`, `SYNC_FOOTBALL_MIN`, `SYNC_F1_MIN`). Время прошлых обновлений берётся из журнала `sync_runs`, поэтому перезапуск не запускает всё заново. `npm run db:down` — остановить базу (данные сохраняются в томе Docker).

Без `DATABASE_URL` или при выключенной базе `/api/events` отдаёт мок, приложение продолжает работать.

В обычном браузере приложение работает без Telegram (имя пользователя — заглушка «A»). Сбросить онбординг можно внизу экрана «Профиль».

## Как открыть в Telegram

1. Создай бота у @BotFather и впиши его токен в `.env.local` (`TELEGRAM_BOT_TOKEN`). Тогда `/api/auth/telegram` проверяет подпись `initData`.
2. Один раз установи cloudflared: `winget install -e --id Cloudflare.cloudflared` (потом открой новое окно PowerShell).
3. Запусти приложение (`npm run dev`), а во втором окне — `npm run tg`. Скрипт поднимет временный HTTPS-туннель Cloudflare к localhost:3000, дождётся, пока его адрес появится в DNS (обычно 1–5 минут; если открыть раньше, будет ERR_NAME_NOT_RESOLVED), и сам поставит боту кнопку меню «Расписание».
4. В Telegram открой бота и нажми «Расписание». Адрес туннеля меняется при каждом запуске, кнопка обновляется автоматически.

## Экраны

| Путь | Экран |
|---|---|
| `/onboarding/timezone` → `/sports` → `/teams` | Онбординг (3 шага). Из профиля эти же экраны открываются для редактирования |
| `/` | Сегодня: событие в эфире, «Далее» с обратным отсчётом, остальные события |
| `/tomorrow` | Завтра: главное событие, остальные, «матчей нет» по дисциплинам |
| `/week` | Неделя по дням, пустые дни подряд схлопываются |
| `/event/[id]` | Карточка события: время у тебя и на месте, напоминание, экспорт в .ics |
| `/profile` | Часовой пояс, дисциплины, команды, уведомления |

## API

- `GET /api/events?tz=Europe/Prague` — события в UTC на окно «−2 дня … +9 дней» из БД; дисциплины без адаптера добираются из мока (`EVENTS_MOCK=off` — отключить). Заголовок `x-events-source`: `db` или `mock`
- `GET /api/events/:id/ics` — экспорт события в календарь
- `GET /api/teams?sports=football,cs2&q=spirit&limit=20&league=АПЛ` — каталог команд (лимит на дисциплину, `league` — вкладка лиги)
- `GET /api/profile`, `PUT /api/profile` — профиль пользователя Telegram (таблица `users`). Запрос подписывается заголовком `Authorization: tma <initData>`, подпись проверяется токеном бота на каждом запросе. Вне Telegram профиль хранится только в браузере
- `POST /api/auth/telegram` — проверка `initData` (HMAC по документации Telegram)

## Устройство

- `src/lib/types.ts` — единая модель события и профиля
- `src/lib/mock-events.ts` — моковые события (даты считаются от текущего момента)
- `db/migrations/` — SQL-миграции (`events`, `sync_runs`), применяются `npm run db:migrate`
- `src/server/adapters/` — адаптеры источников, приводят данные к единой модели: `jolpica-f1.ts` (+ справочник трасс `f1-names.ts`), `football-data.ts` (+ русские названия клубов `football-names.ts`), `pandascore.ts` (+ русские подписи турниров и этапов `esports-names.ts`)
- `src/server/teams-repo.ts`, `teams-service.ts`, `GET /api/teams` — каталог команд из БД для онбординга (поиск, логотипы)
- `src/server/sync.ts` — синхронизация: адаптер → upsert в `events`, журнал в `sync_runs`
- `src/server/events-service.ts` — сервис событий для API (БД + мок)
- `scripts/` — `migrate.ts`, `sync.ts`, `worker.ts` (запускаются через `tsx`)
- `docs/data-sources.md` — итог ресерча источников данных
- `src/lib/time.ts` — часовые пояса на чистом `Intl`: хранение в UTC, пересчёт только при выводе, DST учитывается автоматически
- `src/lib/store.tsx` — профиль (пока в `localStorage`), загрузка событий, фильтр по профилю
- `src/lib/telegram.ts` — обвязка Telegram WebApp: `ready`/`expand`, цвета шапки, BackButton, хаптика
- `src/components/` — UI-кит в стиле макетов

## Что дальше

- Перенести профиль из `localStorage` в сервис пользователей (PostgreSQL) и сессию по `initData`
- Отправлять настройки напоминаний и дайджеста в планировщик и бота
