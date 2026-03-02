/**
 * Permission graph — grant/revoke/validate agent access scopes.
 *
 * Scope format: "read:fact", "write:preference", "delete:event", "export", etc.
 * Wildcard scopes: "read:*" covers all read:X scopes, "write:*" covers all write:X.
 */

import { v4 as uuidv4 } from "uuid";
import { getGrant, saveGrant, revokeGrant, listGrants } from "../db/repository.js";
import { verifySignature, canonicalBytes } from "../identity/keypair.js";
import type { PermissionGrant } from "../memory/types.js";

export class PermissionError extends Error {
  constructor(message: string, public statusCode = 403) {
    super(message);
    this.name = "PermissionError";
  }
}

export function scopeAllowed(grantedScopes: string[], requiredScope: string): boolean {
  if (grantedScopes.includes(requiredScope)) return true;
  const [action] = requiredScope.split(":");
  if (action && grantedScopes.includes(`${action}:*`)) return true;
  return false;
}

export function requireScope(grantId: string, requiredScope: string): PermissionGrant {
  const grant = getGrant(grantId);

  if (!grant) {
    throw new PermissionError(
      `Grant ${grantId} not found or has been revoked/expired`,
      401
    );
  }

  if (!scopeAllowed(grant.scopes, requiredScope)) {
    throw new PermissionError(
      `Grant ${grantId} does not have required scope: ${requiredScope}`
    );
  }

  return grant;
}

export function createGrant(params: {
  userId: string;
  agentId: string;
  scopes: string[];
  expiresAt?: string | null;
  userPublicKey: string;
  signature: string;
  grantId?: string;
  createdAt?: string;
}): PermissionGrant {
  const grantId = params.grantId ?? uuidv4();
  // Use client-provided createdAt so the signature verification matches what the client signed
  const createdAt = params.createdAt ?? new Date().toISOString();

  const payload = canonicalBytes({
    grantId,
    userId: params.userId,
    agentId: params.agentId,
    scopes: params.scopes,
    expiresAt: params.expiresAt ?? null,
    createdAt,
  });

  if (!verifySignature(params.userPublicKey, payload, params.signature)) {
    throw new PermissionError(
      "Invalid signature on permission grant — must be signed by user's private key",
      401
    );
  }

  const grant: PermissionGrant = {
    grantId,
    userId: params.userId,
    agentId: params.agentId,
    scopes: params.scopes,
    expiresAt: params.expiresAt ?? null,
    revoked: false,
    signature: params.signature,
    createdAt,
  };

  saveGrant(grant);
  return grant;
}

export { getGrant, revokeGrant, listGrants };
