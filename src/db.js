const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');

const configuredPath = process.env.DATABASE_FILE || './data/internships.sqlite';
const dbPath = path.resolve(configuredPath);
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new DatabaseSync(dbPath);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS internships (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    domain TEXT NOT NULL,
    mode TEXT NOT NULL CHECK (mode IN ('Remote', 'Hybrid', 'On-site')),
    location TEXT NOT NULL,
    skills TEXT NOT NULL DEFAULT '[]',
    openings INTEGER NOT NULL CHECK (openings > 0),
    description TEXT NOT NULL DEFAULT '',
    company TEXT NOT NULL DEFAULT 'Example Organisation',
    application_url TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_internships_domain ON internships(domain);
  CREATE INDEX IF NOT EXISTS idx_internships_mode ON internships(mode);
`);

module.exports = db;
