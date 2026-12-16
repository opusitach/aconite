-- Единая модель события (раздел 8 описания). Время старта всегда в UTC (timestamptz).
CREATE TABLE events (
  id            text PRIMARY KEY,               -- наш id, стабильный между синхронизациями
  source        text NOT NULL,                  -- jolpica-f1, football-data, pandascore
  external_id   text NOT NULL,                  -- id события у источника
  sport         text NOT NULL,                  -- SportId: f1, football, cs2 ...
  title         text NOT NULL,
  tournament    text NOT NULL,
  short_name    text,
  stage         text,
  participants  jsonb NOT NULL DEFAULT '[]',    -- [{id, name, short}]
  starts_at     timestamptz NOT NULL,
  duration_min  integer NOT NULL,
  status        text,                           -- scheduled | postponed | cancelled ...; NULL = считать по времени
  venue_city    text NOT NULL DEFAULT '',
  venue_tz      text NOT NULL DEFAULT 'UTC',    -- IANA, для «времени на месте»
  segments      jsonb,                          -- например ["Q1","Q2","Q3"]
  raw           jsonb,                          -- исходная запись источника, для отладки
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source, external_id)
);

CREATE INDEX events_starts_at_idx ON events (starts_at);
CREATE INDEX events_sport_starts_at_idx ON events (sport, starts_at);

-- Журнал запусков синхронизации: когда, какой источник, сколько событий, ошибка.
CREATE TABLE sync_runs (
  id           bigserial PRIMARY KEY,
  source       text NOT NULL,
  started_at   timestamptz NOT NULL DEFAULT now(),
  finished_at  timestamptz,
  ok           boolean,
  upserted     integer,
  error        text
);
