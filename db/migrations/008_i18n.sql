-- Переводы названий: основная запись — по-русски, здесь — другие языки.
-- events.i18n: {"en": {"title", "tournament", "shortName", "stage", "venueCity",
--                      "participants": {"<id>": {"name", "short"}}}}
-- teams.i18n:  {"en": {"name", "short", "league"}}
ALTER TABLE events ADD COLUMN i18n jsonb NOT NULL DEFAULT '{}';
ALTER TABLE teams  ADD COLUMN i18n jsonb NOT NULL DEFAULT '{}';
