# Aconite — Telegram Mini App

Персональный спортивный календарь (футбол, F1, CS2…) внутри Telegram. Next.js 16 (App Router) + TypeScript, сейчас на моковых данных. Дизайн — концепт «Pit Wall».

## Запуск

```bash
npm install
npm run dev        # http://localhost:3000
```

В обычном браузере приложение работает без Telegram (имя пользователя — заглушка «A»). Сбросить онбординг можно внизу экрана «Профиль».

## Как открыть в Telegram

1. Создай бота у @BotFather, затем `/newapp` (или Bot Settings → Menu Button) и укажи HTTPS-URL приложения.
2. Для локальной разработки пробрось порт через туннель (`cloudflared tunnel --url http://localhost:3000` или `ngrok http 3000`) и вставь полученный URL.
3. Скопируй `.env.example` в `.env.local` и заполни `TELEGRAM_BOT_TOKEN`: тогда `/api/auth/telegram` начнёт проверять подпись `initData`.

## Экраны

| Путь | Экран |
|---|---|
| `/onboarding/timezone` → `/sports` → `/teams` | Онбординг (3 шага). Из профиля эти же экраны открываются для редактирования |
| `/` | Сегодня: событие в эфире, «Далее» с обратным отсчётом, остальные события |
| `/tomorrow` | Завтра: главное событие, остальные, «матчей нет» по дисциплинам |
| `/week` | Неделя по дням, пустые дни подряд схлопываются |
| `/event/[id]` | Карточка события: время у тебя и на месте, напоминание, экспорт в .ics |
| `/profile` | Часовой пояс, дисциплины, команды, уведомления |

## API (мок)

- `GET /api/events?tz=Europe/Prague` — события в UTC (`tz` нужен только моку, чтобы привязать дни к «сегодня»)
- `GET /api/events/:id/ics` — экспорт события в календарь
- `POST /api/auth/telegram` — проверка `initData` (HMAC по документации Telegram)

## Устройство

- `src/lib/types.ts` — единая модель события и профиля
- `src/lib/mock-events.ts` — моковый сервис событий (даты считаются от текущего момента)
- `src/lib/time.ts` — часовые пояса на чистом `Intl`: хранение в UTC, пересчёт только при выводе, DST учитывается автоматически
- `src/lib/store.tsx` — профиль (пока в `localStorage`), загрузка событий, фильтр по профилю
- `src/lib/telegram.ts` — обвязка Telegram WebApp: `ready`/`expand`, цвета шапки, BackButton, хаптика
- `src/components/` — UI-кит в стиле макетов

## Что дальше

- Перенести профиль из `localStorage` в сервис пользователей (PostgreSQL) и сессию по `initData`
- Заменить `getMockEvents` на сервис событий и адаптеры (Jolpica-F1, football-data.org, PandaScore)
- Отправлять настройки напоминаний и дайджеста в планировщик и бота
