-- Пользователи Telegram и их профили (дисциплины, команды, часовой пояс, уведомления).
-- Профиль хранится целиком в jsonb: его форма пока меняется вместе с интерфейсом.
CREATE TABLE users (
  telegram_id   bigint PRIMARY KEY,
  username      text,
  first_name    text NOT NULL DEFAULT '',
  language_code text,
  profile       jsonb,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  last_seen_at  timestamptz NOT NULL DEFAULT now()
);
