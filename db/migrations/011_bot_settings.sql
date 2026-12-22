-- Настройки, которые меняются командами бота.
-- muted_until — пауза уведомлений (/mute): до этого момента не пишем; 'infinity' — пока не включат сами.
-- Отдельно от profile: приложение сохраняет профиль целиком и затёрло бы паузу.
ALTER TABLE users ADD COLUMN muted_until timestamptz;
-- Растёт, когда профиль меняет бот (/language): открытое приложение видит новую метку и берёт профиль с сервера.
ALTER TABLE users ADD COLUMN bot_rev integer NOT NULL DEFAULT 0;
