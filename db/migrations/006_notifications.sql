-- Журнал отправленных уведомлений: одно и то же (дайджест за день, напоминание о матче)
-- не уходит дважды, даже если планировщик перезапустили.
CREATE TABLE notifications (
  user_id  bigint NOT NULL REFERENCES users (telegram_id) ON DELETE CASCADE,
  kind     text NOT NULL,            -- digest | reminder | weekend
  key      text NOT NULL,            -- дата дайджеста или событие+время начала+срок напоминания
  sent_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, kind, key)
);
CREATE INDEX notifications_sent_at_idx ON notifications (sent_at);

-- Пользователь заблокировал бота: не пишем ему, пока снова не нажмёт /start.
ALTER TABLE users ADD COLUMN blocked_at timestamptz;
