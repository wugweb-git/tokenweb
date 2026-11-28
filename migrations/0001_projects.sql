-- Saved token projects. Each project keeps its tokens as a JSON array of
-- { path, type, value, description? } (see lib/projects/tokens.ts).
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  tokens TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS projects_updated_at ON projects (updated_at DESC);
