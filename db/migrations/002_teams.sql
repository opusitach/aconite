-- Каталог команд: заполняется адаптерами, из него выбираются команды в онбординге.
CREATE TABLE teams (
  id           text PRIMARY KEY,               -- наш id, он же participants[].id в событиях
  source       text NOT NULL,
  external_id  text NOT NULL,
  sport        text NOT NULL,
  name         text NOT NULL,
  short        text NOT NULL,                  -- подпись в кружке-логотипе
  league       text NOT NULL DEFAULT '',       -- подпись под названием: лига или турниры
  logo_url     text,
  country      text,
  weight       integer NOT NULL DEFAULT 0,     -- для сортировки: чем больше, тем выше в списке
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source, external_id)
);

CREATE INDEX teams_sport_idx ON teams (sport, weight DESC, name);
CREATE INDEX teams_name_idx ON teams (lower(name));
