-- Результат события: счёт матча или итоговый протокол сессии F1 (см. EventResult в src/lib/types.ts)
ALTER TABLE events ADD COLUMN result jsonb;
