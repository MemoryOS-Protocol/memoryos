/**
 * Memory Engine — the heart of MemoryOS.
 *
 * Handles two operations:
 *   1. write() — validates, scores, classifies, persists, and indexes a memory object
 *   2. query() — semantic + structured search returning ranked memory objects
 *
 * Write pipeline (sequential, fails-fast):
 *   SIGNATURE VERIFY → PERMISSION CHECK → CONFLICT DETECT →
 *   IMPORTANCE SCORE → CLASSIFY LIFECYCLE → PERSIST → VECTOR INDEX → AUDIT
 */

import { v4 as uuidv4 } from "uuid";
import { verifySignature, canonicalBytes } from "../identity/keypair.js";
import { requireScope } from "../permissions/graph.js";
import { audit } from "../audit/log.js";
import {
  saveMemoryObject,
  getMemoryObject,
  listMemoryObjects,
  softDeleteMemoryObject,
  getAllForExport,
} from "../db/repository.js";
import { upsertVector, semanticSearch, deleteVector } from "../db/vectors.js";
import type {
  MemoryObject,
  WriteRequest,
  WriteResponse,
  QueryRequest,
  QueryResponse,
} from "./types.js";

// ── Importance scoring ────────────────────────────────────────────────────────

function scoreImportance(obj: MemoryObject): number {
  let score = 0.5;

  const payload = obj.payload as Record<string, unknown>;
  if (payload.source === "user_asserted") score += 0.2;
  if (payload.source === "agent_learned") score -= 0.1;

  if (obj.type === "event" && Array.isArray(payload.participants)) {
    score += Math.min(0.1 * (payload.participants as unknown[]).length, 0.2);
  }

  if (obj.type === "profile") score = 0.9;
  if (obj.type === "preference") score = 0.8;

  if (obj.type === "fact" && typeof payload.confidence === "number") {
    score = 0.5 + 0.4 * (payload.confidence as number);
  }

  return Math.min(1.0, Math.max(0.0, score));
}

function classifyLifecycle(
  obj: MemoryObject,
  importance: number
): MemoryObject["lifecycle"] {
  if (obj.type === "profile" || obj.type === "preference") return "long_term";
  if (importance >= 0.7) return "long_term";
  if (importance >= 0.4) return "short_term";
  return "ephemeral";
}

function extractText(obj: MemoryObject): string {
  const p = obj.payload as Record<string, unknown>;
  switch (obj.type) {
    case "profile":
      return [p.name, p.occupation, p.communicationStyle, p.language]
        .filter(Boolean)
        .join(". ");
    case "preference":
      return `${p.category}: ${p.key} = ${JSON.stringify(p.value)}. ${p.description ?? ""}`;
    case "fact":
      return `${p.statement} (tags: ${(p.tags as string[]).join(", ")})`;
    case "event":
      return `${p.title}. ${p.description ?? ""} Outcome: ${p.outcome ?? ""}`;
    case "summary":
      return String(p.content ?? "");
    default:
      return JSON.stringify(obj.payload);
  }
}

// ── Write ─────────────────────────────────────────────────────────────────────

export async function writeMemory(
  request: WriteRequest,
  grantId: string
): Promise<WriteResponse> {
  const { userId, memoryObject, policyHints: _policyHints } = request;
  const obj = memoryObject;

  // 1. Permission check (sync)
  const grant = requireScope(grantId, `write:${obj.type}`);
  if (grant.userId !== userId) {
    throw new Error("Grant user_id does not match request user_id");
  }

  // 2. Signature verification (if present)
  if (obj.signature) {
    const agentPublicKey = grant.agentId;
    const payload = obj.payload as Record<string, unknown>;
    const signable = canonicalBytes({
      id: obj.id,
      type: obj.type,
      userId: obj.userId,
      createdAt: obj.createdAt,
      updatedAt: obj.updatedAt,
      payload,
    });
    if (!verifySignature(agentPublicKey, signable, obj.signature)) {
      throw new Error("Invalid memory object signature");
    }
  }

  // 3. Conflict detection
  const conflictsDetected: string[] = [];
  if (obj.type === "fact") {
    const factPayload = obj.payload as { contradicts?: string[] };
    if (factPayload.contradicts && factPayload.contradicts.length > 0) {
      conflictsDetected.push(...factPayload.contradicts);
    }
  }

  // 4. Importance + lifecycle
  const importance = scoreImportance(obj);
  const lifecycle = classifyLifecycle(obj, importance);

  // 5. Build final object
  const finalObj: MemoryObject = {
    ...obj,
    userId,
    importance,
    lifecycle,
    updatedAt: new Date().toISOString(),
    agentId: grant.agentId,
  };

  // 6. Persist (sync)
  saveMemoryObject(finalObj);

  // 7. Index in Qdrant (async, non-fatal)
  if (obj.type !== "embedding") {
    const text = extractText(finalObj);
    if (text.trim()) {
      await upsertVector(finalObj.id, userId, text, obj.type).catch((err: Error) => {
        console.warn("Vector indexing failed (non-fatal):", err.message);
      });
    }
  }

  // 8. Audit (sync)
  const auditEntry = audit({
    userId,
    operation: "memory.write",
    agentId: grant.agentId,
    memoryObjectId: finalObj.id,
    meta: { type: obj.type, lifecycle, importance },
  });

  return {
    memoryObjectId: finalObj.id,
    version: finalObj.version,
    lifecycle,
    importance,
    conflictsDetected,
    auditId: auditEntry.auditId,
  };
}

// ── Query ─────────────────────────────────────────────────────────────────────

export async function queryMemory(
  request: QueryRequest,
  grantId: string
): Promise<QueryResponse> {
  const { userId, query, types, limit, minImportance, tags } = request;

  requireScope(grantId, "read:*");

  // 1. Semantic search via Qdrant
  const vectorResults = await semanticSearch({
    userId,
    query,
    types: types.length > 0 ? types : undefined,
    limit: limit * 2,
  }).catch(() => [] as { memoryObjectId: string; score: number }[]);

  // 2. Fetch from SQLite by vector results, or fall back to structured search
  let results: { memoryObject: MemoryObject; relevanceScore: number }[] = [];

  if (vectorResults.length > 0) {
    const fetched = vectorResults
      .map((vr) => {
        const obj = getMemoryObject(vr.memoryObjectId, userId);
        return obj ? { memoryObject: obj, relevanceScore: vr.score } : null;
      })
      .filter(Boolean) as typeof results;
    results = fetched;
  } else {
    const objects = listMemoryObjects({
      userId,
      types: types.length > 0 ? (types as string[]) : undefined,
      limit,
      minImportance,
    });
    results = objects.map((obj) => ({ memoryObject: obj, relevanceScore: obj.importance }));
  }

  // 3. Structured filters
  if (minImportance > 0) {
    results = results.filter((r) => r.memoryObject.importance >= minImportance);
  }
  if (tags.length > 0) {
    results = results.filter((r) => {
      const p = r.memoryObject.payload as { tags?: string[] };
      return p.tags?.some((t) => tags.includes(t)) ?? false;
    });
  }
  if (request.timeRange?.from || request.timeRange?.to) {
    results = results.filter((r) => {
      if (r.memoryObject.type !== "event") return true;
      const p = r.memoryObject.payload as { occurredAt?: string };
      if (!p.occurredAt) return true;
      const t = new Date(p.occurredAt).getTime();
      const from = request.timeRange?.from ? new Date(request.timeRange.from).getTime() : 0;
      const to = request.timeRange?.to ? new Date(request.timeRange.to).getTime() : Infinity;
      return t >= from && t <= to;
    });
  }

  // 4. Rank and trim
  results = results
    .sort((a, b) => {
      const scoreA = a.relevanceScore * 0.7 + a.memoryObject.importance * 0.3;
      const scoreB = b.relevanceScore * 0.7 + b.memoryObject.importance * 0.3;
      return scoreB - scoreA;
    })
    .slice(0, limit);

  audit({
    userId,
    operation: "memory.query",
    meta: { query: query.slice(0, 100), resultCount: results.length },
  });

  return {
    results,
    queryId: uuidv4(),
  };
}

// ── Delete ────────────────────────────────────────────────────────────────────

export async function deleteMemory(
  memoryObjectId: string,
  userId: string,
  grantId: string
): Promise<boolean> {
  const obj = getMemoryObject(memoryObjectId, userId);
  if (!obj) return false;

  requireScope(grantId, `delete:${obj.type}`);

  const deleted = softDeleteMemoryObject(memoryObjectId, userId);
  if (deleted) {
    await deleteVector(memoryObjectId).catch(() => {});
    audit({ userId, operation: "memory.delete", memoryObjectId });
  }
  return deleted;
}

// ── Direct fetch ──────────────────────────────────────────────────────────────

export function getMemory(
  memoryObjectId: string,
  userId: string,
  grantId: string
): MemoryObject | null {
  const obj = getMemoryObject(memoryObjectId, userId);
  if (!obj) return null;

  requireScope(grantId, `read:${obj.type}`);
  audit({ userId, operation: "memory.read", memoryObjectId });
  return obj;
}

export { getAllForExport };
