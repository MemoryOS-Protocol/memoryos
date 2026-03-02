/**
 * @memoryos-protocol/sdk — TypeScript SDK for the MemoryOS Protocol
 *
 * Built entirely with pure functions. No classes, no `new`, no `this`.
 *
 * ── Quick start (connect shorthand) ────────────────────────────────────────
 *
 *   import { connect, generateKeypair } from "@memoryos-protocol/sdk";
 *
 *   const keypair = generateKeypair();
 *   const mem = connect({
 *     nodeUrl: "http://localhost:3000",
 *     userId: keypair.userId,
 *     privateKey: keypair.privateKey,
 *     grantId: "your-grant-id",
 *   });
 *
 *   await mem.write({ type: "preference", payload: { key: "language", value: "TypeScript" } });
 *   const results = await mem.query("what language does this user prefer?");
 *   const snapshot = await mem.export();
 *
 * ── Individual functions (full control) ────────────────────────────────────
 *
 *   import { writeMemory, queryMemory, exportAccount } from "@memoryos-protocol/sdk";
 *
 *   const config = { nodeUrl, userId, privateKey, grantId };
 *   await writeMemory(config, { type: "fact", payload: { statement: "I prefer TypeScript" } });
 *
 * ── Pure builders (great for tests) ────────────────────────────────────────
 *
 *   import { buildMemoryObject, buildQueryRequest, buildAuthHeader } from "@memoryos-protocol/sdk";
 *
 *   // All clock/randomness inputs are explicit — no mocking needed
 *   const obj = buildMemoryObject(input, userId, "fixed-uuid", "2026-01-01T00:00:00Z");
 */

// Crypto / identity — all pure
export {
  generateKeypair,
  deriveUserId,
  signMessage,
  verifySignature,
  canonicalBytes,
  sha256Hex,
} from "./keypair.js";
export type { KeyPair } from "./keypair.js";

// Auth header construction — all pure
export { buildAuthHeader, buildRequestMessage } from "./auth.js";
export type { AuthParams } from "./auth.js";

// Memory object builders — all pure
export {
  buildMemoryObject,
  buildWriteRequest,
  buildQueryRequest,
} from "./memory.js";
export type {
  MemoryType,
  MemoryObjectInput,
  MemoryObject,
  WriteRequest,
  QueryRequest,
  WriteResult,
  QueryResult,
  StateSnapshot,
} from "./memory.js";

// API client — pure builders + thin impure HTTP edges
export {
  connect,
  buildHeaders,
  sendRequest,
  createAccount,
  grantPermission,
  writeMemory,
  queryMemory,
  listMemory,
  getMemory,
  deleteMemory,
  exportAccount,
  importAccount,
} from "./client.js";
export type {
  NodeConfig,
  MemoryOSAPI,
  GrantParams,
  PermissionGrant,
} from "./client.js";
