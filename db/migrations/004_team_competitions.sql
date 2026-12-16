-- В каких турнирах играет команда (например {"АПЛ","Лига чемпионов"}) — для вкладок лиг в онбординге.
ALTER TABLE teams ADD COLUMN competitions text[] NOT NULL DEFAULT '{}';
CREATE INDEX teams_competitions_idx ON teams USING gin (competitions);
