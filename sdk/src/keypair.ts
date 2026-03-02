/**
 * Pure cryptographic functions for the MemoryOS Protocol.
 *
 * All functions here are pure: same inputs → same outputs, no side effects.
 * Exception: generateKeypair() is intentionally non-deterministic (reads OS entropy).
 */

import { createHash } from "node:crypto";
import nacl from "tweetnacl";
import bs58 from "bs58";

export interface KeyPair {
  readonly publicKey: string;   // base58-encoded Ed25519 public key
  readonly privateKey: string;  // base58-encoded Ed25519 secret key — never send to node
  readonly userId: string;      // deterministic ID: base58(sha256(publicKeyBytes))
}

/** Generate a new Ed25519 keypair from OS entropy. Not pure by nature. */
export function generateKeypair(): KeyPair {
  const kp = nacl.sign.keyPair();
  const publicKey = bs58.encode(kp.publicKey);
  const privateKey = bs58.encode(kp.secretKey);
  return { publicKey, privateKey, userId: deriveUserId(publicKey) };
}

/** Pure: derive a stable user_id from a base58 public key. */
export function deriveUserId(publicKeyB58: string): string {
  const bytes = bs58.decode(publicKeyB58);
  const hash = createHash("sha256").update(bytes).digest();
  return bs58.encode(hash);
}

/** Pure: sign a message with a base58-encoded Ed25519 private key. */
export function signMessage(privateKeyB58: string, message: Uint8Array): string {
  const secretKey = bs58.decode(privateKeyB58);
  const sig = nacl.sign.detached(message, secretKey);
  return bs58.encode(sig);
}

/** Pure: verify an Ed25519 signature. Returns true if valid. */
export function verifySignature(
  publicKeyB58: string,
  message: Uint8Array,
  sigB58: string
): boolean {
  try {
    return nacl.sign.detached.verify(
      message,
      bs58.decode(sigB58),
      bs58.decode(publicKeyB58)
    );
  } catch {
    return false;
  }
}

/**
 * Pure: produce canonical UTF-8 bytes of an object for signing.
 * Keys are sorted to guarantee deterministic serialization.
 */
export function canonicalBytes(obj: Record<string, unknown>): Uint8Array {
  return new TextEncoder().encode(
    JSON.stringify(obj, Object.keys(obj).sort())
  );
}

/**
 * Pure: compute a real SHA-256 hex digest of a string.
 * Used for body hashing in request signatures.
 */
export function sha256Hex(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}
