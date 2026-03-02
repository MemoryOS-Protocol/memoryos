/**
 * CLI keypair generator.
 * Usage: npm run keygen
 *        npx tsx scripts/keygen.ts
 */

import { generateKeypair } from "../src/identity/keypair.js";

const keypair = generateKeypair();

console.log("\n──────────────────────────────────────────");
console.log("  MemoryOS Keypair Generated");
console.log("──────────────────────────────────────────");
console.log(`  User ID:     ${keypair.userId}`);
console.log(`  Public Key:  ${keypair.publicKey}`);
console.log(`  Private Key: ${keypair.privateKey}`);
console.log("──────────────────────────────────────────");
console.log("  ⚠  SAVE YOUR PRIVATE KEY. It is not stored anywhere.");
console.log("  ⚠  Your User ID is derived from the public key.");
console.log("──────────────────────────────────────────\n");
