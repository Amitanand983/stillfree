-- Daily limits for /api/search and /api/visits (src/lib/daily-guard.ts). D1 database: stillfree-visits.
-- Safe to run twice. Rows from earlier days are deleted when the first request of a new day arrives.
-- Never stored: IP addresses, search text, cookies.
CREATE TABLE IF NOT EXISTS daily_salt (
  day TEXT PRIMARY KEY, -- YYYY-MM-DD, UTC
  salt TEXT NOT NULL    -- random, new every day
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS daily_use (
  day TEXT NOT NULL,
  kind TEXT NOT NULL,   -- 'search' or 'visit'
  who TEXT NOT NULL,    -- salted hash of the IP address, or 'all' for the site-wide total
  n INTEGER NOT NULL,
  PRIMARY KEY (day, kind, who)
) WITHOUT ROWID;
