# Политика конфиденциальности Aconite

*Обновлено 22 декабря 2026 г. · [English version below](#privacy-policy-aconite)*

Aconite — Telegram-бот [@acon1te_bot](https://t.me/acon1te_bot) и мини-приложение с личным спортивным расписанием. Это некоммерческий проект: без рекламы, без платных функций, данные никому не продаются и не передаются.

## Какие данные хранятся

Когда ты открываешь приложение или пишешь боту, Telegram передаёт нам часть данных аккаунта. Мы сохраняем:

- **Telegram ID, имя, username и язык Telegram** — чтобы узнавать тебя и писать на твоём языке;
- **настройки из приложения** — часовой пояс, дисциплины, выбранные команды, пилотов F1, время дайджеста, напоминания, пауза уведомлений и язык;
- **служебные отметки** — время последнего визита, какие уведомления уже отправлены (чтобы не прислать дважды), заблокирован ли бот.

Мы **не** получаем и не храним номер телефона, переписку (кроме команд боту, которые сразу обрабатываются и не сохраняются), геолокацию, контакты, платёжные данные.

## Зачем

Только чтобы показывать твоё расписание и присылать дайджест, напоминания и результаты, которые ты включил в настройках.

## Где и сколько хранится

- Данные хранятся в базе PostgreSQL на сервере проекта.
- Профиль хранится, пока ты его не удалишь.
- Журнал отправленных уведомлений очищается через 30 дней.
- Расписание матчей берётся из открытых источников (OpenF1, Jolpica-F1, football-data.org, PandaScore); твои данные им не передаются.

## Как удалить данные

- Отправь боту команду **/delete** и нажми «Удалить» — профиль и история уведомлений удалятся сразу. Копия настроек на устройстве сбросится, когда снова откроешь приложение. Если потом снова откроешь приложение или нажмёшь /start, профиль создастся заново.
- Если заблокировать бота, он перестанет присылать сообщения, но профиль останется до /delete.

## Связь

Вопросы и просьбы — через [Issues в репозитории проекта](https://github.com/opusitach/aconite/issues).

---

# Privacy Policy (Aconite)

*Updated 22 December 2026*

Aconite is the Telegram bot [@acon1te_bot](https://t.me/acon1te_bot) and mini app with a personal sports schedule. It is a non-commercial project: no ads, no paid features, and your data is never sold or shared.

## What we store

When you open the app or message the bot, Telegram passes us part of your account data. We store:

- **Telegram ID, name, username and Telegram language** — to recognise you and reply in your language;
- **your app settings** — time zone, sports, chosen teams and F1 drivers, digest time, reminders, notification pause and language;
- **service records** — when you last visited, which notifications were already sent (so none is sent twice), and whether the bot is blocked.

We do **not** receive or store your phone number, chats (bot commands are processed immediately and not saved), location, contacts or payment details.

## Why

Only to show your schedule and send the digest, reminders and results you turned on.

## Where and for how long

- Data is kept in a PostgreSQL database on the project's server.
- Your profile is kept until you delete it.
- The log of sent notifications is cleared after 30 days.
- Match schedules come from open sources (OpenF1, Jolpica-F1, football-data.org, PandaScore); none of your data is sent to them.

## Deleting your data

- Send **/delete** to the bot and tap “Delete” — your profile and notification history are removed immediately. The copy of your settings on the device is reset the next time you open the app. If you open the app or tap /start again later, a new profile is created.
- Blocking the bot stops all messages, but the profile stays until /delete.

## Contact

Questions and requests: [Issues in the project repository](https://github.com/opusitach/aconite/issues).
