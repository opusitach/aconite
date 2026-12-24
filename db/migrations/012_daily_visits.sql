-- Посещения по дням для страницы статистики (/stats): только число людей, без имён и Telegram ID.
CREATE TABLE daily_visits (
  day    date PRIMARY KEY,
  people integer NOT NULL
);

-- День последнего посещения: чтобы одного человека не посчитать за день дважды.
ALTER TABLE users ADD COLUMN visited_on date;

-- Последний визит уже известен. Кто был сегодня — уже посчитан, прошлые дни не восстановить: там виден только последний визит.
UPDATE users SET visited_on = (last_seen_at AT TIME ZONE 'UTC')::date;
INSERT INTO daily_visits (day, people)
  SELECT visited_on, count(*) FROM users WHERE visited_on = (now() AT TIME ZONE 'UTC')::date GROUP BY visited_on;
