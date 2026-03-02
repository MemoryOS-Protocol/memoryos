/**
 * Request-level authentication for the MemoryOS Protocol.
 *
 * Every API request from an agent must include:
 *   Authorization: MemoryOS agent_id=<id>, grant_id=<id>, timestamp=<iso>, signature=<sig>
 *
 * The signature covers: agent_id + grant_id + timestamp + method + path + body_hash
 * Replay protection: timestamp must be within ±5 minutes of server time.
 */

import { createHash } from "node:crypto";
import { verifySignature } from "./keypair.js";

const SIGNATURE_WINDOW_MS = 5 * 60 * 1000;

export interface AuthParams {
  agentId: string;
  grantId: string;
  timestamp: string;
  signature: string;
}

export class AuthError extends Error {
  constructor(
    message: string,
    public statusCode = 401
  ) {
    super(message);
    this.name = "AuthError";
  }
}

/** Parse the MemoryOS Authorization header into structured params. */
export function parseAuthHeader(authorization: string): AuthParams {
  if (!authorization.startsWith("MemoryOS ")) {
    throw new AuthError("Authorization header must start with 'MemoryOS '");
  }

  const params: Record<string, string> = {};
  const parts = authorization.slice("MemoryOS ".length).split(", ");
  for (const part of parts) {
    const eqIdx = part.indexOf("=");
    if (eqIdx !== -1) {
      params[part.slice(0, eqIdx).trim()] = part.slice(eqIdx + 1).trim();
    }
  }

  const { agent_id, grant_id, timestamp, signature } = params;
  if (!agent_id || !grant_id || !timestamp || !signature) {
    throw new AuthError(
      "Authorization header missing required params: agent_id, grant_id, timestamp, signature"
    );
  }

  return { agentId: agent_id, grantId: grant_id, timestamp, signature };
}

/** Build the canonical bytes that must be signed for a given request. */
export function buildRequestMessage(
  params: Omit<AuthParams, "signature">,
  method: string,
  path: string,
  bodyHash: string
): Uint8Array {
  const canonical = JSON.stringify(
    {
      agent_id: params.agentId,
      grant_id: params.grantId,
      timestamp: params.timestamp,
      method: method.toUpperCase(),
      path,
      body_hash: bodyHash,
    },
    Object.keys({
      agent_id: "",
      grant_id: "",
      timestamp: "",
      method: "",
      path: "",
      body_hash: "",
    }).sort()
  );
  return new TextEncoder().encode(canonical);
}

/**
 * Verify a signed API request.
 * Framework-agnostic: pass in the raw values from whatever HTTP library you use.
 */
export async function verifyRequest(params: {
  authorization: string;
  method: string;
  path: string;
  body: unknown;
  agentPublicKey: string;
}): Promise<AuthParams> {
  const authParams = parseAuthHeader(params.authorization);

  const ts = new Date(authParams.timestamp);
  if (isNaN(ts.getTime())) {
    throw new AuthError("Invalid timestamp in Authorization header");
  }
  if (Math.abs(Date.now() - ts.getTime()) > SIGNATURE_WINDOW_MS) {
    throw new AuthError("Request timestamp outside acceptable window (replay protection)");
  }

  const rawBody = params.body
    ? Buffer.from(JSON.stringify(params.body))
    : Buffer.alloc(0);
  const bodyHash = createHash("sha256").update(rawBody).digest("hex");
  const message = buildRequestMessage(authParams, params.method, params.path, bodyHash);

  if (!verifySignature(params.agentPublicKey, message, authParams.signature)) {
    throw new AuthError("Invalid request signature");
  }

  return authParams;
}
