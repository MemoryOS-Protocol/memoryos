/**
 * MemoryOS Quickstart — complete first-run flow in one file.
 *
 * Run with:
 *   bun examples/quickstart.ts
 *   npx tsx examples/quickstart.ts
 *
 * Prerequisites:
 *   docker-compose up -d   (starts the node on localhost:3000)
 */

import { generateKeypair, createAccount, grantPermission, connect } from "@memoryos-protocol/sdk";

const NODE_URL = process.env.MEMORYOS_NODE_URL ?? "http://localhost:3000";

async function main() {
  // ── Step 1: Generate a keypair ─────────────────────────────────────────────
  //
  // In production, generate this once and store the private key securely.
  // Here we generate fresh each run for demo purposes.

  const keypair = generateKeypair();
  console.log("Keypair generated");
  console.log("  User ID:    ", keypair.userId);
  console.log("  Public Key: ", keypair.publicKey);

  // ── Step 2: Register with the node ────────────────────────────────────────

  const account = await createAccount(NODE_URL, keypair);
  console.log("\nAccount created on node:", account.nodeId);

  // ── Step 3: Grant yourself agent permission ────────────────────────────────
  //
  // Agents need a signed grant before they can read or write memory.
  // Here we grant broad access for the demo — scope down in production.

  const grant = await grantPermission(NODE_URL, keypair, {
    agentId: "quickstart-demo",
    scopes: ["read:*", "write:*", "delete:*", "export"],
  });
  console.log("\nPermission granted:", grant.grantId);

  // ── Step 4: Connect and write memory ──────────────────────────────────────

  const mem = connect({
    nodeUrl: NODE_URL,
    userId: keypair.userId,
    privateKey: keypair.privateKey,
    grantId: grant.grantId,
    agentId: "quickstart-demo",
  });

  await mem.write({
    type: "profile",
    payload: {
      name: "Demo User",
      occupation: "Software Engineer",
      language: "en",
      communicationStyle: "direct",
    },
  });

  await mem.write({
    type: "preference",
    payload: {
      category: "code",
      key: "language",
      value: "TypeScript",
      description: "Strongly preferred over JavaScript",
    },
  });

  await mem.write({
    type: "fact",
    payload: {
      statement: "Building a user-owned AI memory protocol",
      confidence: 1.0,
      source: "user_asserted",
      tags: ["work", "startup"],
    },
  });

  await mem.write({
    type: "event",
    payload: {
      title: "Shipped MemoryOS v0.1.0",
      description: "First public release of the MemoryOS protocol",
      occurredAt: new Date().toISOString(),
      participants: ["ethan"],
      outcome: "success",
      tags: ["milestone", "work"],
    },
  });

  console.log("\nWrote 4 memory objects (profile, preference, fact, event)");

  // ── Step 5: Query memory ──────────────────────────────────────────────────

  console.log("\n--- Semantic query: 'what is this person building?' ---");
  const results = await mem.query("what is this person building?", { limit: 3 });

  for (const r of results) {
    console.log(
      `  [${r.relevanceScore.toFixed(2)}] ${r.memoryObject.type}:`,
      JSON.stringify(r.memoryObject.payload).slice(0, 80)
    );
  }

  // ── Step 6: List by type ──────────────────────────────────────────────────

  console.log("\n--- All preferences ---");
  const prefs = await mem.list({ type: "preference" });
  for (const p of prefs) {
    const payload = p.memoryObject.payload as { key: string; value: unknown };
    console.log(`  ${payload.key}: ${payload.value}`);
  }

  // ── Step 7: Export full snapshot ──────────────────────────────────────────

  const snapshot = await mem.export();
  console.log(
    `\nExported snapshot: ${snapshot.memoryObjects.length} objects, protocol v${snapshot.protocolVersion}`
  );
  console.log("Snapshot signed by node:", snapshot.sourceNodeId);

  console.log("\nDone. Your memory is yours.");
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
