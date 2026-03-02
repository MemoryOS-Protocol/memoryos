/**
 * Pure auth-header construction for the MemoryOS Protocol.
 *
 * All functions are pure — they take all their inputs explicitly,
 * including `now` (timestamp), so they are fully testable without mocking.
 */

import { signMessage, canonicalBytes, sha256Hex } from "./keypair.js";

export interface AuthParams {
  readonly agentId: string;
  readonly grantId: string;
  readonly privateKey: string;
  readonly method: string;
  readonly path: string;
  readonly body: string;
  readonly now: string; // ISO-8601 timestamp — injected so function stays pure
}

/**
 * Pure: build the canonical message bytes that must be signed for a request.
 * Same inputs always produce the same bytes.
 */
export function buildRequestMessage(
  agentId: string,
  grantId: string,
  method: string,
  path: string,
  body: string,
  now: string
): Uint8Array {
  return canonicalBytes({
    agent_id: agentId,
    grant_id: grantId,
    timestamp: now,
    method: method.toUpperCase(),
    path,
    body_hash: sha256Hex(body),
  });
}

/**
 * Pure: build the full MemoryOS Authorization header string.
 * All inputs — including the current timestamp — are passed explicitly.
 */
export function buildAuthHeader(params: AuthParams): string {
  const { agentId, grantId, privateKey, method, path, body, now } = params;

  const message = buildRequestMessage(agentId, grantId, method, path, body, now);
  const signature = signMessage(privateKey, message);

  return [
    "MemoryOS",
    `agent_id=${agentId}`,
    `grant_id=${grantId}`,
    `timestamp=${now}`,
    `signature=${signature}`,
  ].join(", ").replace("MemoryOS,", "MemoryOS");
}
