/**
 * Ed25519 keypair management per the MemoryOS Protocol.
 *
 * Identity model:
 *   - Each user has an Ed25519 keypair
 *   - The private key NEVER leaves the client
 *   - user_id = base58(sha256(publicKeyBytes)) — deterministic, stable
 *   - All memory writes are signed by the private key (or a delegated agent key)
 */

import { createHash, randomBytes } from "node:crypto";
import nacl from "tweetnacl";
import { encodeBase64, decodeBase64 } from "tweetnacl-util";
import bs58 from "bs58";

export interface KeyPair {
  publicKey: string;   // base58-encoded
  privateKey: string;  // base58-encoded (keep secret, never send to node)
  userId: string;      // deterministic ID derived from public key
}

/** Generate a new Ed25519 keypair. */
export function generateKeypair(): KeyPair {
  const kp = nacl.sign.keyPair();
  const publicKey = bs58.encode(kp.publicKey);
  const privateKey = bs58.encode(kp.secretKey);
  const userId = deriveUserId(publicKey);
  return { publicKey, privateKey, userId };
}

/**
 * Derive a deterministic user_id from a base58-encoded public key.
 * user_id = base58(sha256(publicKeyBytes))
 */
export function deriveUserId(publicKeyB58: string): string {
  const publicKeyBytes = bs58.decode(publicKeyB58);
  const hash = createHash("sha256").update(publicKeyBytes).digest();
  return bs58.encode(hash);
}

/** Sign a message with a base58-encoded Ed25519 private key. Returns base58 signature. */
export function signMessage(privateKeyB58: string, message: Uint8Array): string {
  const secretKey = bs58.decode(privateKeyB58);
  const signature = nacl.sign.detached(message, secretKey);
  return bs58.encode(signature);
}

/** Verify an Ed25519 signature. Returns true if valid. */
export function verifySignature(
  publicKeyB58: string,
  message: Uint8Array,
  signatureB58: string
): boolean {
  try {
    const publicKey = bs58.decode(publicKeyB58);
    const signature = bs58.decode(signatureB58);
    return nacl.sign.detached.verify(message, signature, publicKey);
  } catch {
    return false;
  }
}

/** Produce the canonical UTF-8 bytes of an object for signing.
 *  Keys are sorted to guarantee deterministic serialization. */
export function canonicalBytes(obj: Record<string, unknown>): Uint8Array {
  return new TextEncoder().encode(
    JSON.stringify(obj, Object.keys(obj).sort())
  );
}
