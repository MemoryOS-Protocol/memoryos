/**
 * Immutable hash-chained audit log.
 *
 * Every read, write, delete, export, and permission operation is appended.
 * Each entry includes the SHA-256 hash of the previous entry, forming a chain.
 * Tampering with any entry breaks the chain — making it detectable.
 */

import { createHash } from "node:crypto";
import { v4 as uuidv4 } from "uuid";
import { appendAuditEntry, getLatestAuditHash, getAuditLog } from "../db/repository.js";
import type { AuditRow } from "../db/repository.js";

export type AuditOperation =
  | "account.create"
  | "memory.write"
  | "memory.read"
  | "memory.delete"
  | "account.export"
  | "account.import"
  | "permission.grant"
  | "permission.revoke"
  | "memory.query";

export interface AuditEntry {
  auditId: string;
  userId: string;
  operation: AuditOperation;
  agentId?: string | null;
  memoryObjectId?: string | null;
  timestamp: string;
  previousHash: string;
  entryHash: string;
  meta?: Record<string, unknown> | null;
}

function computeEntryHash(entry: Omit<AuditEntry, "entryHash">): string {
  const canonical = JSON.stringify(
    {
      auditId: entry.auditId,
      userId: entry.userId,
      operation: entry.operation,
      agentId: entry.agentId ?? null,
      memoryObjectId: entry.memoryObjectId ?? null,
      timestamp: entry.timestamp,
      previousHash: entry.previousHash,
      meta: entry.meta ?? null,
    },
    Object.keys({
      auditId: "",
      userId: "",
      operation: "",
      agentId: "",
      memoryObjectId: "",
      timestamp: "",
      previousHash: "",
      meta: "",
    }).sort()
  );
  return createHash("sha256").update(canonical).digest("hex");
}

export function audit(params: {
  userId: string;
  operation: AuditOperation;
  agentId?: string | null;
  memoryObjectId?: string | null;
  meta?: Record<string, unknown> | null;
}): AuditEntry {
  const auditId = uuidv4();
  const timestamp = new Date().toISOString();
  const previousHash = getLatestAuditHash(params.userId);

  const entryWithoutHash: Omit<AuditEntry, "entryHash"> = {
    auditId,
    userId: params.userId,
    operation: params.operation,
    agentId: params.agentId ?? null,
    memoryObjectId: params.memoryObjectId ?? null,
    timestamp,
    previousHash,
    meta: params.meta ?? null,
  };

  const entryHash = computeEntryHash(entryWithoutHash);
  const entry: AuditEntry = { ...entryWithoutHash, entryHash };

  appendAuditEntry(entry);
  return entry;
}

export function queryAuditLog(
  userId: string,
  limit = 100,
  offset = 0
): AuditRow[] {
  return getAuditLog(userId, limit, offset);
}

export function verifyAuditChain(userId: string): {
  valid: boolean;
  brokenAtEntry?: string;
} {
  const entries = getAuditLog(userId, 10000, 0);
  const sorted = [...entries].reverse();

  for (let i = 0; i < sorted.length; i++) {
    const entry = sorted[i];
    const expectedPreviousHash = i === 0 ? "GENESIS" : sorted[i - 1].entryHash;

    if (entry.previousHash !== expectedPreviousHash) {
      return { valid: false, brokenAtEntry: entry.auditId };
    }

    const computed = computeEntryHash({
      auditId: entry.auditId,
      userId: entry.userId,
      operation: entry.operation as AuditOperation,
      agentId: entry.agentId ?? null,
      memoryObjectId: entry.memoryObjectId ?? null,
      timestamp: entry.timestamp,
      previousHash: entry.previousHash,
      meta: entry.meta ? JSON.parse(entry.meta) : null,
    });

    if (computed !== entry.entryHash) {
      return { valid: false, brokenAtEntry: entry.auditId };
    }
  }

  return { valid: true };
}
