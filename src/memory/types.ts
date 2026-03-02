/**
 * MemoryOS Protocol — Memory Object type definitions and Zod schemas.
 *
 * Six memory types form the complete state of a user's AI account.
 * Every object is signed, timestamped, and versioned.
 */

import { z } from "zod";

// ── Enums ─────────────────────────────────────────────────────────────────────

export const MemoryTypeEnum = z.enum([
  "profile",
  "preference",
  "fact",
  "event",
  "summary",
  "embedding",
]);
export type MemoryType = z.infer<typeof MemoryTypeEnum>;

export const MemoryLifecycleEnum = z.enum([
  "long_term",
  "short_term",
  "ephemeral",
  "archived",
]);
export type MemoryLifecycle = z.infer<typeof MemoryLifecycleEnum>;

// ── Payload schemas ───────────────────────────────────────────────────────────

export const ProfilePayload = z.object({
  name: z.string().optional(),
  timezone: z.string().optional(),
  language: z.string().optional(),
  occupation: z.string().optional(),
  communicationStyle: z.string().optional(),
  custom: z.record(z.unknown()).default({}),
});
export type ProfilePayload = z.infer<typeof ProfilePayload>;

export const PreferencePayload = z.object({
  category: z.string(),
  key: z.string(),
  value: z.unknown(),
  description: z.string().optional(),
});
export type PreferencePayload = z.infer<typeof PreferencePayload>;

export const FactPayload = z.object({
  statement: z.string(),
  confidence: z.number().min(0).max(1).default(1.0),
  source: z
    .enum(["user_asserted", "agent_learned", "imported"])
    .default("user_asserted"),
  tags: z.array(z.string()).default([]),
  contradicts: z.array(z.string()).default([]), // other fact IDs
});
export type FactPayload = z.infer<typeof FactPayload>;

export const EventPayload = z.object({
  title: z.string(),
  description: z.string().optional(),
  occurredAt: z.string().datetime(),
  durationSeconds: z.number().int().optional(),
  participants: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
  outcome: z.string().optional(),
});
export type EventPayload = z.infer<typeof EventPayload>;

export const SummaryPayload = z.object({
  content: z.string(),
  summarizes: z.array(z.string()).default([]), // memory object IDs
  compressionRatio: z.number().optional(),
  modelId: z.string().optional(),
});
export type SummaryPayload = z.infer<typeof SummaryPayload>;

export const EmbeddingPayload = z.object({
  referencesId: z.string(),
  modelId: z.string(),
  modelVersion: z.string(),
  vector: z.array(z.number()),
  dimensions: z.number().int(),
});
export type EmbeddingPayload = z.infer<typeof EmbeddingPayload>;

// ── Memory Object base ────────────────────────────────────────────────────────

export const MemoryObjectSchema = z.object({
  id: z.string().uuid(),
  type: MemoryTypeEnum,
  version: z.number().int().min(1).default(1),
  userId: z.string(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  expiresAt: z.string().datetime().nullable().optional(),
  importance: z.number().min(0).max(1).default(0.5),
  lifecycle: MemoryLifecycleEnum.default("long_term"),
  signature: z.string().nullable().optional(),
  agentId: z.string().nullable().optional(),
  deleted: z.boolean().default(false),
  payload: z.record(z.unknown()),
});
export type MemoryObject = z.infer<typeof MemoryObjectSchema>;

// ── Request / Response schemas ────────────────────────────────────────────────

export const WriteRequestSchema = z.object({
  userId: z.string(),
  memoryObject: MemoryObjectSchema,
  policyHints: z
    .object({
      allowOverwrite: z.boolean().default(true),
      requireConfirmation: z.boolean().default(false),
      mergeStrategy: z.enum(["replace", "merge", "append"]).default("replace"),
    })
    .default({}),
});
export type WriteRequest = z.infer<typeof WriteRequestSchema>;

export const WriteResponseSchema = z.object({
  memoryObjectId: z.string(),
  version: z.number(),
  lifecycle: MemoryLifecycleEnum,
  importance: z.number(),
  conflictsDetected: z.array(z.string()),
  auditId: z.string(),
});
export type WriteResponse = z.infer<typeof WriteResponseSchema>;

export const QueryRequestSchema = z.object({
  userId: z.string(),
  query: z.string(),
  types: z.array(MemoryTypeEnum).default([]),
  limit: z.number().int().min(1).max(100).default(10),
  minImportance: z.number().min(0).max(1).default(0),
  timeRange: z
    .object({
      from: z.string().datetime().optional(),
      to: z.string().datetime().optional(),
    })
    .optional(),
  tags: z.array(z.string()).default([]),
});
export type QueryRequest = z.infer<typeof QueryRequestSchema>;

export const QueryResultSchema = z.object({
  memoryObject: MemoryObjectSchema,
  relevanceScore: z.number(),
});

export const QueryResponseSchema = z.object({
  results: z.array(QueryResultSchema),
  queryId: z.string().uuid(),
});
export type QueryResponse = z.infer<typeof QueryResponseSchema>;

export const StateSnapshotSchema = z.object({
  snapshotId: z.string().uuid(),
  protocolVersion: z.string().default("0.1.0"),
  userId: z.string(),
  exportedAt: z.string().datetime(),
  sourceNodeId: z.string(),
  memoryObjects: z.array(MemoryObjectSchema),
  auditLog: z.array(z.record(z.unknown())).default([]),
  permissions: z.array(z.record(z.unknown())).default([]),
  signature: z.string().nullable().optional(),
});
export type StateSnapshot = z.infer<typeof StateSnapshotSchema>;

// ── Permission schemas ────────────────────────────────────────────────────────

export const PERMISSION_SCOPES = [
  "read:*",
  "read:profile",
  "read:preference",
  "read:fact",
  "read:event",
  "read:summary",
  "write:*",
  "write:profile",
  "write:preference",
  "write:fact",
  "write:event",
  "write:summary",
  "delete:*",
  "delete:fact",
  "delete:event",
  "export",
  "audit:read",
] as const;
export type PermissionScope = (typeof PERMISSION_SCOPES)[number];

export const PermissionGrantSchema = z.object({
  grantId: z.string().uuid(),
  userId: z.string(),
  agentId: z.string(),
  scopes: z.array(z.string()),
  expiresAt: z.string().datetime().nullable().optional(),
  signature: z.string(),
  createdAt: z.string().datetime(),
  revoked: z.boolean().default(false),
});
export type PermissionGrant = z.infer<typeof PermissionGrantSchema>;
