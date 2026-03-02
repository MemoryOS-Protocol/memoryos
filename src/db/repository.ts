/**
 * Data access layer — all database reads and writes go through here.
 * Raw SQL via bun:sqlite. No ORM. If you want Drizzle or Prisma, drop it in.
 */

import { getDb } from "./index.js";
import type { MemoryObject, PermissionGrant } from "../memory/types.js";

// ── Raw row types (snake_case matches SQLite column names) ─────────────────────

interface AccountRow {
  user_id: string;
  public_key: string;
  created_at: string;
}

interface MemoryRow {
  id: string;
  type: string;
  version: number;
  user_id: string;
  created_at: string;
  updated_at: string;
  expires_at: string | null;
  importance: number;
  lifecycle: string;
  signature: string | null;
  agent_id: string | null;
  deleted: number;
  payload: string;
}

interface GrantRow {
  grant_id: string;
  user_id: string;
  agent_id: string;
  scopes: string;
  expires_at: string | null;
  revoked: number;
  signature: string;
  created_at: string;
}

export interface AuditRow {
  auditId: string;
  userId: string;
  operation: string;
  agentId: string | null;
  memoryObjectId: string | null;
  timestamp: string;
  previousHash: string;
  entryHash: string;
  meta: string | null;
}

// ── Row mappers ────────────────────────────────────────────────────────────────

function rowToMemoryObject(row: MemoryRow): MemoryObject {
  return {
    id: row.id,
    type: row.type as MemoryObject["type"],
    version: row.version,
    userId: row.user_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    expiresAt: row.expires_at ?? null,
    importance: row.importance,
    lifecycle: row.lifecycle as MemoryObject["lifecycle"],
    signature: row.signature ?? null,
    agentId: row.agent_id ?? null,
    deleted: row.deleted !== 0,
    payload: JSON.parse(row.payload),
  };
}

function rowToGrant(row: GrantRow): PermissionGrant {
  return {
    grantId: row.grant_id,
    userId: row.user_id,
    agentId: row.agent_id,
    scopes: JSON.parse(row.scopes),
    expiresAt: row.expires_at ?? null,
    revoked: row.revoked !== 0,
    signature: row.signature,
    createdAt: row.created_at,
  };
}

function rowToAuditRow(row: {
  audit_id: string;
  user_id: string;
  operation: string;
  agent_id: string | null;
  memory_object_id: string | null;
  timestamp: string;
  previous_hash: string;
  entry_hash: string;
  meta: string | null;
}): AuditRow {
  return {
    auditId: row.audit_id,
    userId: row.user_id,
    operation: row.operation,
    agentId: row.agent_id,
    memoryObjectId: row.memory_object_id,
    timestamp: row.timestamp,
    previousHash: row.previous_hash,
    entryHash: row.entry_hash,
    meta: row.meta,
  };
}

// ── User accounts ──────────────────────────────────────────────────────────────

export function createAccount(userId: string, publicKey: string) {
  const db = getDb();
  const createdAt = new Date().toISOString();
  db.query(
    "INSERT INTO user_accounts (user_id, public_key, created_at) VALUES (?, ?, ?)"
  ).run(userId, publicKey, createdAt);
  return { userId, publicKey, createdAt };
}

export function getAccount(userId: string) {
  const db = getDb();
  const row = db
    .query<AccountRow, [string]>(
      "SELECT * FROM user_accounts WHERE user_id = ?"
    )
    .get(userId);
  if (!row) return null;
  return { userId: row.user_id, publicKey: row.public_key, createdAt: row.created_at };
}

export function getAccountByPublicKey(publicKey: string) {
  const db = getDb();
  const row = db
    .query<AccountRow, [string]>(
      "SELECT * FROM user_accounts WHERE public_key = ?"
    )
    .get(publicKey);
  if (!row) return null;
  return { userId: row.user_id, publicKey: row.public_key, createdAt: row.created_at };
}

export function getPublicKey(userId: string): string | null {
  const account = getAccount(userId);
  return account?.publicKey ?? null;
}

// ── Memory objects ─────────────────────────────────────────────────────────────

export function saveMemoryObject(obj: MemoryObject): MemoryObject {
  const db = getDb();
  db.query(`
    INSERT INTO memory_objects
      (id, type, version, user_id, created_at, updated_at, expires_at,
       importance, lifecycle, signature, agent_id, deleted, payload)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      version    = excluded.version,
      updated_at = excluded.updated_at,
      importance = excluded.importance,
      lifecycle  = excluded.lifecycle,
      signature  = excluded.signature,
      deleted    = excluded.deleted,
      payload    = excluded.payload
  `).run(
    obj.id,
    obj.type,
    obj.version,
    obj.userId,
    obj.createdAt,
    obj.updatedAt,
    obj.expiresAt ?? null,
    obj.importance,
    obj.lifecycle,
    obj.signature ?? null,
    obj.agentId ?? null,
    obj.deleted ? 1 : 0,
    JSON.stringify(obj.payload)
  );
  return obj;
}

export function getMemoryObject(id: string, userId: string): MemoryObject | null {
  const db = getDb();
  const row = db
    .query<MemoryRow, [string, string]>(
      "SELECT * FROM memory_objects WHERE id = ? AND user_id = ? AND deleted = 0"
    )
    .get(id, userId);
  return row ? rowToMemoryObject(row) : null;
}

export function listMemoryObjects(params: {
  userId: string;
  types?: string[];
  limit?: number;
  offset?: number;
  minImportance?: number;
}): MemoryObject[] {
  const db = getDb();
  const { userId, types, limit = 50, offset = 0, minImportance = 0 } = params;

  const rows = db
    .query<MemoryRow, [string, number, number, number]>(
      `SELECT * FROM memory_objects
       WHERE user_id = ? AND deleted = 0 AND importance >= ?
       ORDER BY updated_at DESC
       LIMIT ? OFFSET ?`
    )
    .all(userId, minImportance, limit, offset);

  const filtered =
    types && types.length > 0 ? rows.filter((r) => types.includes(r.type)) : rows;

  return filtered.map(rowToMemoryObject);
}

export function getAllForExport(userId: string): MemoryObject[] {
  const db = getDb();
  const rows = db
    .query<MemoryRow, [string]>("SELECT * FROM memory_objects WHERE user_id = ?")
    .all(userId);
  return rows.map(rowToMemoryObject);
}

export function softDeleteMemoryObject(id: string, userId: string): boolean {
  const db = getDb();
  const result = db
    .query(
      "UPDATE memory_objects SET deleted = 1, updated_at = ? WHERE id = ? AND user_id = ?"
    )
    .run(new Date().toISOString(), id, userId);
  return (result as { changes: number }).changes > 0;
}

// ── Permission grants ──────────────────────────────────────────────────────────

export function saveGrant(grant: PermissionGrant) {
  const db = getDb();
  db.query(`
    INSERT INTO permission_grants
      (grant_id, user_id, agent_id, scopes, expires_at, revoked, signature, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    grant.grantId,
    grant.userId,
    grant.agentId,
    JSON.stringify(grant.scopes),
    grant.expiresAt ?? null,
    grant.revoked ? 1 : 0,
    grant.signature,
    grant.createdAt
  );
  return grant;
}

export function getGrant(grantId: string): PermissionGrant | null {
  const db = getDb();
  const row = db
    .query<GrantRow, [string]>(
      "SELECT * FROM permission_grants WHERE grant_id = ? AND revoked = 0"
    )
    .get(grantId);
  if (!row) return null;
  if (row.expires_at && new Date(row.expires_at) < new Date()) return null;
  return rowToGrant(row);
}

export function revokeGrant(grantId: string): boolean {
  const db = getDb();
  const result = db
    .query("UPDATE permission_grants SET revoked = 1 WHERE grant_id = ?")
    .run(grantId);
  return (result as { changes: number }).changes > 0;
}

export function listGrants(userId: string): PermissionGrant[] {
  const db = getDb();
  const rows = db
    .query<GrantRow, [string]>(
      "SELECT * FROM permission_grants WHERE user_id = ? AND revoked = 0"
    )
    .all(userId);
  const now = new Date();
  return rows
    .filter((r) => !r.expires_at || new Date(r.expires_at) > now)
    .map(rowToGrant);
}

// ── Audit log ──────────────────────────────────────────────────────────────────

export function appendAuditEntry(entry: {
  auditId: string;
  userId: string;
  operation: string;
  agentId?: string | null;
  memoryObjectId?: string | null;
  timestamp: string;
  previousHash: string;
  entryHash: string;
  meta?: Record<string, unknown> | null;
}): void {
  const db = getDb();
  db.query(`
    INSERT INTO audit_log
      (audit_id, user_id, operation, agent_id, memory_object_id,
       timestamp, previous_hash, entry_hash, meta)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    entry.auditId,
    entry.userId,
    entry.operation,
    entry.agentId ?? null,
    entry.memoryObjectId ?? null,
    entry.timestamp,
    entry.previousHash,
    entry.entryHash,
    entry.meta ? JSON.stringify(entry.meta) : null
  );
}

export function getLatestAuditHash(userId: string): string {
  const db = getDb();
  const row = db
    .query<{ entry_hash: string }, [string]>(
      "SELECT entry_hash FROM audit_log WHERE user_id = ? ORDER BY timestamp DESC LIMIT 1"
    )
    .get(userId);
  return row?.entry_hash ?? "GENESIS";
}

export function getAuditLog(
  userId: string,
  limit = 100,
  offset = 0
): AuditRow[] {
  const db = getDb();
  const rows = db
    .query<
      {
        audit_id: string;
        user_id: string;
        operation: string;
        agent_id: string | null;
        memory_object_id: string | null;
        timestamp: string;
        previous_hash: string;
        entry_hash: string;
        meta: string | null;
      },
      [string, number, number]
    >(
      `SELECT * FROM audit_log
       WHERE user_id = ?
       ORDER BY timestamp DESC
       LIMIT ? OFFSET ?`
    )
    .all(userId, limit, offset);
  return rows.map(rowToAuditRow);
}
