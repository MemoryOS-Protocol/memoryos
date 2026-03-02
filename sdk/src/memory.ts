/**
 * Pure memory object construction functions.
 *
 * These build the request payloads sent to the MemoryOS node.
 * All inputs — including id and timestamp — are passed explicitly,
 * keeping these functions pure and trivially testable.
 */

export type MemoryType = "profile" | "preference" | "fact" | "event" | "summary";

export interface MemoryObjectInput {
  readonly type: MemoryType;
  readonly payload: Record<string, unknown>;
  readonly expiresAt?: string;
}

export interface MemoryObject {
  readonly id: string;
  readonly type: MemoryType;
  readonly version: number;
  readonly userId: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly expiresAt: string | null;
  readonly importance: number;
  readonly lifecycle: "long_term" | "short_term" | "ephemeral";
  readonly signature: null;
  readonly agentId: string | null;
  readonly deleted: false;
  readonly payload: Record<string, unknown>;
}

export interface WriteRequest {
  readonly userId: string;
  readonly memoryObject: MemoryObject;
  readonly policyHints?: Record<string, unknown>;
}

export interface QueryRequest {
  readonly userId: string;
  readonly query: string;
  readonly types: ReadonlyArray<MemoryType>;
  readonly limit: number;
  readonly minImportance: number;
  readonly tags: ReadonlyArray<string>;
}

export interface WriteResult {
  readonly memoryObjectId: string;
  readonly version: number;
  readonly lifecycle: string;
  readonly importance: number;
  readonly conflictsDetected: ReadonlyArray<string>;
  readonly auditId: string;
}

export interface QueryResult {
  readonly memoryObject: Readonly<Record<string, unknown>>;
  readonly relevanceScore: number;
}

export interface StateSnapshot {
  readonly snapshotId: string;
  readonly protocolVersion: string;
  readonly userId: string;
  readonly exportedAt: string;
  readonly sourceNodeId: string;
  readonly memoryObjects: ReadonlyArray<Readonly<Record<string, unknown>>>;
  readonly auditLog: ReadonlyArray<Readonly<Record<string, unknown>>>;
  readonly permissions: ReadonlyArray<Readonly<Record<string, unknown>>>;
  readonly signature: string | null;
}

/**
 * Pure: build a MemoryObject payload ready to send to the node.
 * `id` and `now` are passed in explicitly — no hidden Date.now() or uuid() calls.
 */
export function buildMemoryObject(
  input: MemoryObjectInput,
  userId: string,
  id: string,
  now: string,
  agentId: string | null = null
): MemoryObject {
  return {
    id,
    type: input.type,
    version: 1,
    userId,
    createdAt: now,
    updatedAt: now,
    expiresAt: input.expiresAt ?? null,
    importance: 0.5,
    lifecycle: "long_term",
    signature: null,
    agentId,
    deleted: false,
    payload: input.payload,
  };
}

/** Pure: build a WriteRequest envelope. */
export function buildWriteRequest(
  userId: string,
  memoryObject: MemoryObject,
  policyHints?: Record<string, unknown>
): WriteRequest {
  return { userId, memoryObject, policyHints };
}

/** Pure: build a QueryRequest envelope. */
export function buildQueryRequest(
  userId: string,
  query: string,
  options: {
    readonly types?: ReadonlyArray<MemoryType>;
    readonly limit?: number;
    readonly minImportance?: number;
    readonly tags?: ReadonlyArray<string>;
  } = {}
): QueryRequest {
  return {
    userId,
    query,
    types: options.types ?? [],
    limit: options.limit ?? 10,
    minImportance: options.minImportance ?? 0,
    tags: options.tags ?? [],
  };
}
