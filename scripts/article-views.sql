CREATE TABLE IF NOT EXISTS article_views_daily (
  path TEXT NOT NULL,
  day TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 1 CHECK (views >= 0),
  PRIMARY KEY (path, day)
) WITHOUT ROWID;
