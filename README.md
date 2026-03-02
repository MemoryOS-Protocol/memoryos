# MemoryOS

**Your memory, in your hands — today, tomorrow, always.**

---

Every AI you talk to forgets you when the session ends.

The ones that do remember keep your memory locked inside their product. Switch tools and you start over. Switch providers and you lose everything. The more you share, the more dependent you become on someone else's infrastructure, someone else's decisions, someone else's terms of service.

There's a better way — this is a proposal for how it could work.

---

## What we're building

A place where your AI memory lives — owned by you, signed by your keys, readable by any agent, running on any machine.

Not a product. A protocol.

Like email, but for the things AI knows about you. Anyone can run a node. Any agent can plug in. Your memory moves with you, cryptographically verified, for as long as you want it.

```bash
docker-compose up
```

That's a MemoryOS node. Yours. Running locally. No signup, no terms of service, no third party between you and your own mind.

---

## How it works

You have one keypair. Everything else flows from that.

Your User ID is derived from your public key. Every piece of memory written to your account is signed — by you or by an agent you explicitly authorized. Nothing can be silently modified. Everything is timestamped, versioned, and appended to a tamper-evident audit log.

Memory comes in six forms:

| Type | What it stores |
|---|---|
| `profile` | Who you are — name, occupation, language, communication style |
| `preference` | How you like things done — format, tone, tooling, workflows |
| `fact` | Things that are true about you — versioned, tagged, contradictions tracked |
| `event` | Things that happened — timestamped, with participants and outcome |
| `summary` | Compressed history — prevents unbounded growth across long sessions |
| `embedding` | The semantic index — makes search feel like thought, not keyword matching |

Any agent — Claude, a LangChain pipeline, your own code — queries this memory through a single standardized API. They don't need to know where it lives. They just ask.

```typescript
import { connect } from "@memoryos-protocol/sdk";

const mem = connect({ nodeUrl, userId, privateKey, grantId });

await mem.write({
  type: "fact",
  payload: { statement: "I'm building the memory layer for AI" },
});

const results = await mem.query("what is this person building?");
const snapshot = await mem.export(); // signed, portable, yours forever
```

---

## The one rule that makes it real

A self-hosted node and our cloud node must behave identically. Same protocol. Same data format. Same cryptographic guarantees.

If you can't take your memory from one and import it to the other — verified, complete, with full history — then it's not a protocol. It's just another silo with a nicer interface.

We hold ourselves to this. Every release. No exceptions.

---

## Where this fits

MemoryOS doesn't replace the agents you're building or the models you're using. It's the layer beneath them — the place persistent state lives so that each individual agent doesn't have to solve that problem on its own.

| What you're using | How MemoryOS fits |
|---|---|
| Claude / GPT-4 / Llama | Plug in as the reasoning layer. Memory comes from the node. |
| LangChain / LlamaIndex | Write a `MemoryOSChatMessageHistory` adapter. One import. |
| OpenAI Assistants | Sync Assistants memory to your node. It becomes portable. |
| Cursor / Claude Desktop | Connect via MCP. Your preferences follow you across sessions. |
| Your own agents | Read and write memory with three lines of SDK. |

The more agents that read from the same memory store, the more coherent your relationship with AI becomes. Right now they're all strangers. MemoryOS makes them colleagues who share context.

---

## The data model

Four tables. That's it.

| Table | What it stores |
|---|---|
| `user_accounts` | Your User ID, public key, and creation timestamp. One row per user. |
| `memory_objects` | Every piece of memory — typed, versioned, signed, importance-scored, with lifecycle classification. |
| `permission_grants` | What each agent can do — scopes, expiry, and a cryptographic proof you actually authorized it. |
| `audit_log` | Every operation ever performed — hash-chained so any tampering breaks the chain. |

No ORM. Raw SQL. If you want Drizzle or Prisma you can add it yourself — the repository layer is a clean swap. The schema is simple enough to read in two minutes and reason about in ten.

---

## Scale

MemoryOS is designed to scale with you — not against you.

A single user's memory is typically a few thousand records. SQLite handles this trivially and runs with zero configuration. For production deployments with many users, swap `DATABASE_URL` to a PostgreSQL connection string — same SQL, same behavior, horizontal scaling.

Vector search via Qdrant scales to billions of vectors across distributed nodes. It's not part of the core schema — it runs alongside it. If Qdrant is unavailable, the node falls back to structured search automatically.

The `summary` memory type is how unbounded growth gets prevented. Agents that run long sessions compress their history into summaries and archive the originals — the same way your own memory works.

| Concern | How it's handled |
|---|---|
| Single-user memory size | SQLite, zero config, handles millions of rows |
| Multi-user cloud deployment | Swap to PostgreSQL — same SQL queries |
| Semantic search at scale | Qdrant — built for billions of vectors, horizontally distributed |
| Memory that grows forever | `summary` type compresses + archives long sessions |
| Stateless scaling | The node is stateless per request — run N instances behind a load balancer with shared Postgres + Qdrant |

---

## Why no one else has done this

The companies building AI products need your memory inside their product. That's how retention works. That's how training data works. That's how the moat works.

True user-owned memory — where you can verify every write, export everything, and run your own node — is structurally incompatible with that model. You can't be the sovereign custodian of someone's data and also extract value from it without their consent.

We are not a provider. We're a protocol. The distinction is everything.

---

## The stack

Bun + Hono. SQLite (`bun:sqlite`) for self-hosting, Postgres for the cloud. Qdrant for vector search. Ed25519 for identity. Docker for one-command deployment. The SDK is pure functions, no classes, enforced by the linter. Zero ORM — four tables of raw SQL.

Small. Auditable. Yours to run.

---

## Status

Everything described here exists and runs today.

```bash
git clone https://github.com/memoryos/memoryos
cd memoryos && cp .env.example .env
docker-compose up
```

```typescript
import { generateKeypair, createAccount, grantPermission, connect } from "@memoryos-protocol/sdk";

const keypair = generateKeypair();
await createAccount("http://localhost:3000", keypair);
const grant = await grantPermission("http://localhost:3000", keypair, {
  agentId: "my-agent",
  scopes: ["read:*", "write:*"],
});
const mem = connect({ nodeUrl: "http://localhost:3000", ...keypair, grantId: grant.grantId });
await mem.write({ type: "fact", payload: { statement: "I'm building the memory layer for AI" } });
```

[Getting Started](docs/getting-started.md) · [API Reference](docs/api-reference.md) · [Self-Hosting](docs/self-hosting.md) · [Protocol Specification](PROTOCOL.md) · [Contributing](CONTRIBUTING.md)

---

Apache 2.0. The protocol spec is public domain.

*Agents are temporary. State is permanent.*
