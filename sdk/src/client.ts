/**
 * MemoryOS SDK — pure-function API client.
 *
 * Design rules:
 *   - No classes
 *   - All impure operations (network, clock, randomness) are pushed to the edges
 *   - Functions that need a timestamp or ID accept them as explicit parameters
 *   - The "connect" pattern returns a bound set of functions (not a class instance)
 *
 * Usage:
 *   const mem = connect({ nodeUrl, userId, privateKey, grantId });
 *   await mem.write({ type: "fact", payload: { statement: "I prefer TypeScript" } });
 *   const results = await mem.query("what language does this user prefer?");
 */

import { buildAuthHeader } from "./auth.js";
import {
  signMessage,
  canonicalBytes,
  type KeyPair,
} from "./keypair.js";
import {
  buildMemoryObject,
  buildWriteRequest,
  buildQueryRequest,
  type MemoryObjectInput,
  type MemoryObject,
  type WriteResult,
  type QueryResult,
  type StateSnapshot,
} from "./memory.js";

export interface NodeConfig {
  readonly nodeUrl: string;
  readonly userId: string;
  readonly privateKey: string;
  readonly grantId: string;
  readonly agentId?: string;
}

// ── Pure: build request headers ───────────────────────────────────────────────

export function buildHeaders(
  config: NodeConfig,
  method: string,
  path: string,
  body: string,
  now: string
): Record<string, string> {
  const agentId = config.agentId ?? config.userId;
  return {
    "Content-Type": "application/json",
    Authorization: buildAuthHeader({
      agentId,
      grantId: config.grantId,
      privateKey: config.privateKey,
      method,
      path,
      body,
      now,
    }),
  };
}

// ── Impure edge: HTTP transport ───────────────────────────────────────────────

export async function sendRequest<T>(
  nodeUrl: string,
  method: string,
  path: string,
  headers: Record<string, string>,
  body?: string
): Promise<T> {
  const response = await fetch(`${nodeUrl}${path}`, {
    method,
    headers,
    body: body ?? undefined,
  });
  const data = (await response.json()) as Record<string, unknown>;
  if (!response.ok) {
    throw new Error(
      `MemoryOS ${response.status}: ${(data["error"] as string) ?? "Unknown error"}`
    );
  }
  return data as T;
}

// ── Impure edge: full API calls (clock + network) ─────────────────────────────

export async function writeMemory(
  config: NodeConfig,
  input: MemoryObjectInput
): Promise<WriteResult> {
  const now = new Date().toISOString();
  const id = globalThis.crypto.randomUUID();
  const agentId = config.agentId ?? null;

  const memoryObject = buildMemoryObject(input, config.userId, id, now, agentId);
  const body = JSON.stringify(buildWriteRequest(config.userId, memoryObject));
  const headers = buildHeaders(config, "POST", "/v1/memory/write", body, now);

  return sendRequest<WriteResult>(config.nodeUrl, "POST", "/v1/memory/write", headers, body);
}

export async function queryMemory(
  config: NodeConfig,
  query: string,
  options: {
    readonly types?: ReadonlyArray<MemoryObjectInput["type"]>;
    readonly limit?: number;
    readonly minImportance?: number;
    readonly tags?: ReadonlyArray<string>;
  } = {}
): Promise<ReadonlyArray<QueryResult>> {
  const now = new Date().toISOString();
  const request = buildQueryRequest(config.userId, query, options);
  const body = JSON.stringify(request);
  const headers = buildHeaders(config, "POST", "/v1/memory/query", body, now);

  const response = await sendRequest<{ readonly results: readonly QueryResult[] }>(
    config.nodeUrl,
    "POST",
    "/v1/memory/query",
    headers,
    body
  );
  return response.results;
}

export async function getMemory(
  config: NodeConfig,
  memoryObjectId: string
): Promise<Readonly<Record<string, unknown>>> {
  const now = new Date().toISOString();
  const path = `/v1/memory/${memoryObjectId}?userId=${config.userId}`;
  const headers = buildHeaders(config, "GET", path, "", now);
  return sendRequest(config.nodeUrl, "GET", path, headers);
}

export async function deleteMemory(
  config: NodeConfig,
  memoryObjectId: string
): Promise<boolean> {
  const now = new Date().toISOString();
  const path = `/v1/memory/${memoryObjectId}?userId=${config.userId}`;
  const headers = buildHeaders(config, "DELETE", path, "", now);
  const result = await sendRequest<{ readonly deleted: boolean }>(
    config.nodeUrl,
    "DELETE",
    path,
    headers
  );
  return result.deleted;
}

export async function exportAccount(config: NodeConfig): Promise<StateSnapshot> {
  const now = new Date().toISOString();
  const body = JSON.stringify({ userId: config.userId, includeAuditLog: true });
  const headers = buildHeaders(config, "POST", "/v1/account/export", body, now);
  return sendRequest<StateSnapshot>(
    config.nodeUrl,
    "POST",
    "/v1/account/export",
    headers,
    body
  );
}

export async function importAccount(
  config: NodeConfig,
  snapshot: StateSnapshot
): Promise<{ readonly importedObjects: number }> {
  const now = new Date().toISOString();
  const body = JSON.stringify(snapshot);
  const headers = buildHeaders(config, "POST", "/v1/account/import", body, now);
  return sendRequest(config.nodeUrl, "POST", "/v1/account/import", headers, body);
}

// ── Identity + setup helpers ──────────────────────────────────────────────────

/**
 * Register a keypair with a node, creating a new MemoryOS account.
 * The signature proves you own the private key — it is never sent.
 */
export async function createAccount(
  nodeUrl: string,
  keypair: KeyPair
): Promise<{ userId: string; nodeId: string; createdAt: string }> {
  const createdAt = new Date().toISOString();
  const signature = signMessage(
    keypair.privateKey,
    canonicalBytes({ publicKey: keypair.publicKey, createdAt })
  );
  return sendRequest(
    nodeUrl,
    "POST",
    "/v1/identity/create",
    { "Content-Type": "application/json" },
    JSON.stringify({ publicKey: keypair.publicKey, createdAt, signature })
  );
}

export interface GrantParams {
  readonly agentId: string;
  readonly scopes: readonly string[];
  readonly expiresAt?: string | null;
}

export interface PermissionGrant {
  readonly grantId: string;
  readonly userId: string;
  readonly agentId: string;
  readonly scopes: readonly string[];
  readonly expiresAt: string | null;
  readonly createdAt: string;
}

/**
 * Grant an agent permission to access your memory.
 * Signs the full grant payload so the node can verify your consent.
 */
export async function grantPermission(
  nodeUrl: string,
  keypair: KeyPair,
  params: GrantParams
): Promise<PermissionGrant> {
  const grantId = globalThis.crypto.randomUUID();
  const createdAt = new Date().toISOString();

  const signature = signMessage(
    keypair.privateKey,
    canonicalBytes({
      grantId,
      userId: keypair.userId,
      agentId: params.agentId,
      scopes: [...params.scopes],
      expiresAt: params.expiresAt ?? null,
      createdAt,
    })
  );

  return sendRequest(
    nodeUrl,
    "POST",
    "/v1/permissions/grant",
    { "Content-Type": "application/json" },
    JSON.stringify({
      grantId,
      userId: keypair.userId,
      agentId: params.agentId,
      scopes: [...params.scopes],
      expiresAt: params.expiresAt ?? null,
      createdAt,
      signature,
    })
  );
}

/**
 * List memory objects by type (structured, ordered by recency).
 * Useful when you need deterministic ordering rather than semantic ranking.
 */
export async function listMemory(
  config: NodeConfig,
  options: {
    readonly type?: MemoryObjectInput["type"];
    readonly limit?: number;
    readonly offset?: number;
    readonly minImportance?: number;
  } = {}
): Promise<ReadonlyArray<QueryResult>> {
  const now = new Date().toISOString();
  const params = new URLSearchParams({ userId: config.userId });
  if (options.type) params.set("type", options.type);
  if (options.limit) params.set("limit", String(options.limit));
  if (options.offset) params.set("offset", String(options.offset));
  if (options.minImportance) params.set("minImportance", String(options.minImportance));

  const path = `/v1/memory?${params}`;
  const headers = buildHeaders(config, "GET", path, "", now);
  const response = await sendRequest<{ readonly objects: readonly MemoryObject[] }>(
    config.nodeUrl,
    "GET",
    path,
    headers
  );
  // The list endpoint returns raw MemoryObject[] — wrap to match QueryResult shape
  return response.objects.map((obj) => ({
    memoryObject: obj as unknown as Readonly<Record<string, unknown>>,
    relevanceScore: (obj as { importance?: number }).importance ?? 0.5,
  }));
}

// ── Convenience: bound API object (not a class — just a plain object) ─────────

export interface MemoryOSAPI {
  readonly write: (input: MemoryObjectInput) => Promise<WriteResult>;
  readonly query: (
    query: string,
    options?: {
      readonly types?: ReadonlyArray<MemoryObjectInput["type"]>;
      readonly limit?: number;
      readonly minImportance?: number;
    }
  ) => Promise<ReadonlyArray<QueryResult>>;
  readonly list: (options?: {
    readonly type?: MemoryObjectInput["type"];
    readonly limit?: number;
    readonly offset?: number;
  }) => Promise<ReadonlyArray<QueryResult>>;
  readonly get: (id: string) => Promise<Readonly<Record<string, unknown>>>;
  readonly delete: (id: string) => Promise<boolean>;
  readonly export: () => Promise<StateSnapshot>;
  readonly import: (snapshot: StateSnapshot) => Promise<{ readonly importedObjects: number }>;
}

/**
 * Connect to a MemoryOS node and return a bound API object.
 * This is a plain object — no class, no prototype, no `this`.
 */
export function connect(config: NodeConfig): MemoryOSAPI {
  return {
    write: (input) => writeMemory(config, input),
    query: (q, opts) => queryMemory(config, q, opts),
    list: (opts) => listMemory(config, opts),
    get: (id) => getMemory(config, id),
    delete: (id) => deleteMemory(config, id),
    export: () => exportAccount(config),
    import: (snapshot) => importAccount(config, snapshot),
  };
}
