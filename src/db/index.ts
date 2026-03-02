/**
 * Database connection — bun:sqlite with raw SQL.
 * Zero ORM. The schema is four tables. Swap DATABASE_URL for a Postgres
 * connection string and the same SQL runs on pg (with a thin adapter swap).
 */

import { Database } from "bun:sqlite";
import { config } from "../config.js";

let _db: Database | null = null;

export function getDb(): Database {
  if (!_db) throw new Error("Database not initialized. Call initDb() first.");
  return _db;
}

export function initDb(): void {
  const dbPath = config.db.url.replace("file:", "");
  _db = new Database(dbPath);

  _db.exec("PRAGMA journal_mode = WAL");
  _db.exec("PRAGMA foreign_keys = ON");

  _db.exec(`
    CREATE TABLE IF NOT EXISTS user_accounts (
      user_id    TEXT PRIMARY KEY,
      public_key TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS memory_objects (
      id          TEXT PRIMARY KEY,
      type        TEXT NOT NULL,
      version     INTEGER NOT NULL DEFAULT 1,
      user_id     TEXT NOT NULL,
      created_at  TEXT NOT NULL,
      updated_at  TEXT NOT NULL,
      expires_at  TEXT,
      importance  REAL NOT NULL DEFAULT 0.5,
      lifecycle   TEXT NOT NULL DEFAULT 'long_term',
      signature   TEXT,
      agent_id    TEXT,
      deleted     INTEGER NOT NULL DEFAULT 0,
      payload     TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_memory_user_id   ON memory_objects(user_id);
    CREATE INDEX IF NOT EXISTS idx_memory_type       ON memory_objects(type);
    CREATE INDEX IF NOT EXISTS idx_memory_importance ON memory_objects(importance);

    CREATE TABLE IF NOT EXISTS permission_grants (
      grant_id   TEXT PRIMARY KEY,
      user_id    TEXT NOT NULL,
      agent_id   TEXT NOT NULL,
      scopes     TEXT NOT NULL,
      expires_at TEXT,
      revoked    INTEGER NOT NULL DEFAULT 0,
      signature  TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_grants_user_id ON permission_grants(user_id);

    CREATE TABLE IF NOT EXISTS audit_log (
      audit_id         TEXT PRIMARY KEY,
      user_id          TEXT NOT NULL,
      operation        TEXT NOT NULL,
      agent_id         TEXT,
      memory_object_id TEXT,
      timestamp        TEXT NOT NULL,
      previous_hash    TEXT NOT NULL,
      entry_hash       TEXT NOT NULL,
      meta             TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_audit_user_id   ON audit_log(user_id);
    CREATE INDEX IF NOT EXISTS idx_audit_timestamp ON audit_log(timestamp);
  `);
}
