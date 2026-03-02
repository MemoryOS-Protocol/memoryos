Great, now we're all set up. do we have an examples page and then I want to also# Getting Started with MemoryOS

This guide gets you from zero to a running MemoryOS node with a connected agent in under 10 minutes.

## Prerequisites

- Docker + Docker Compose (or Bun if running from source)
- An OpenAI API key (optional — semantic search degrades gracefully without one)

---

## 1. Start your node

```bash
git clone https://github.com/memoryos/memoryos
cd memoryos && cp .env.example .env

# Optional: add your OpenAI key for semantic search
echo "OPENAI_API_KEY=sk-..." >> .env

# Start the node + Qdrant (vector store)
docker-compose up -d

# Verify it's running
curl http://localhost:3000/v1/health
# → {"status":"ok","timestamp":"..."}
```

Or run directly with Bun (no Docker):

```bash
bun src/index.ts
```

---

## 2. Install the SDK

```bash
npm install @memoryos-protocol/sdk
```

---

## 3. First-run setup: keypair, account, permission

This is the full first-run flow in one block. Run it once per user — save the keypair output somewhere secure.

```typescript
import { generateKeypair, createAccount, grantPermission } from "@memoryos-protocol/sdk";

const NODE_URL = "http://localhost:3000";

// Generate a keypair (do this once — save the private key)
const keypair = generateKeypair();
console.log("User ID:", keypair.userId);
console.log("Private Key:", keypair.privateKey); // SAVE THIS — never share it

// Register with the node (proves you own the private key, without sending it)
const account = await createAccount(NODE_URL, keypair);
console.log("Account created on node:", account.nodeId);

// Grant your agent permission to read and write memory
const grant = await grantPermission(NODE_URL, keypair, {
  agentId: "my-agent",
  scopes: ["read:*", "write:fact", "write:preference", "write:event", "export"],
  expiresAt: null, // null = never expires
});

console.log("Grant ID:", grant.grantId); // SAVE THIS — your agent needs it
```

---

## 4. Connect and write memory

```typescript
import { connect } from "@memoryos-protocol/sdk";

const mem = connect({
  nodeUrl: "http://localhost:3000",
  userId: keypair.userId,
  privateKey: keypair.privateKey,
  grantId: grant.grantId,
});

await mem.write({
  type: "preference",
  payload: {
    category: "code",
    key: "language",
    value: "TypeScript",
    description: "Strongly preferred",
  },
});

await mem.write({
  type: "fact",
  payload: {
    statement: "Building a company called MemoryOS",
    confidence: 1.0,
    source: "user_asserted",
    tags: ["work", "startup"],
  },
});
```

---

## 5. Query memory

```typescript
// Semantic search (requires Qdrant + OpenAI key for best results)
const results = await mem.query("what is this person building?", { limit: 5 });

for (const r of results) {
  console.log(`[${r.relevanceScore.toFixed(2)}]`, r.memoryObject.type, r.memoryObject.payload);
}

// Structured list by type (ordered by recency, no vector store needed)
const prefs = await mem.list({ type: "preference" });
```

---

## 6. Export and migrate

This is the protocol guarantee. Your full memory state is portable between any two MemoryOS nodes.

```typescript
// Export from current node
const snapshot = await mem.export();
// → signed JSON snapshot with all memory objects, grants, and audit log

// Import to a different node (e.g. migrating from cloud to self-hosted)
const otherMem = connect({ nodeUrl: "https://your-other-node.com", ...yourConfig });
await otherMem.import(snapshot);
```

---

## Integrations

See the `examples/` directory:

- [`examples/quickstart.ts`](../examples/quickstart.ts) — complete end-to-end in one file
- [`examples/openai/with-memory.ts`](../examples/openai/with-memory.ts) — inject memory into OpenAI system prompts
- [`examples/langchain/memory-store.ts`](../examples/langchain/memory-store.ts) — `MemoryOSChatMessageHistory` for LangChain

---

## Next steps

- [API reference](./api-reference.md)
- [Self-hosting guide](./self-hosting.md)
- [Protocol specification](../PROTOCOL.md)
