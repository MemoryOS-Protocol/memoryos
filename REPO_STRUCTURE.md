# MemoryOS: Repository & Open-Source Strategy

## License Decision: Apache 2.0

**Decision:** Apache 2.0 for all public repositories.

**Rationale:**
- Developer adoption is the primary moat-builder in Phase 1. Apache 2.0 maximizes trust and contribution.
- The real business value is in the cloud-hosted managed service and enterprise SDK licensing — not in restricting the reference implementation.
- SSPL (the MongoDB/Elastic model) slows adoption without meaningfully protecting cloud revenue at this stage. Revisit at $1M ARR if cloud commoditization becomes an active threat.
- Crypto-compatible key design (Ed25519) keeps a future BSL or token-gated cloud tier as an option without changing the open-source license.

**Precedents we follow:** HashiCorp (pre-BSL flip), Grafana, Qdrant — Apache 2.0 core, paid cloud.

---

## Repository Structure

### Option Evaluated: Monorepo vs. Polyrepo

**Decision: Monorepo** (single GitHub repo) for Phase 1.

**Why:**
- Protocol spec + reference implementation + SDKs need to version together during early development
- Reduces contributor friction (one place, one PR process)
- Easier to keep SDK types in sync with protocol changes
- Split into polyrepo when SDKs have separate release cadences (Phase 2+)

---

## Directory Layout

```
memoryos/                          ← root monorepo
│
├── PROTOCOL.md                    ← Canonical protocol specification (v0.1.0)
├── COMPETITIVE_ANALYSIS.md        ← Landscape & positioning reference
├── GTM_STRATEGY.md                ← Go-to-market strategy
├── REPO_STRUCTURE.md              ← This file
├── README.md                      ← Project overview + quickstart
├── LICENSE                        ← Apache 2.0
├── package.json                   ← Node.js project root
├── tsconfig.json                  ← TypeScript config (server)
├── eslint.config.mjs              ← ESLint: strict pure-function rules on SDK
├── docker-compose.yml             ← Full local stack (node + Qdrant)
├── Dockerfile                     ← Production multi-stage container
├── .env.example                   ← Environment variable template
│
├── src/                           ← Reference implementation (TypeScript/Fastify)
│   ├── index.ts                   ← Fastify server entry point
│   ├── config.ts                  ← Environment configuration
│   ├── identity/
│   │   ├── keypair.ts             ← Ed25519 key management (pure functions)
│   │   └── auth.ts                ← Request signature verification
│   ├── memory/
│   │   ├── types.ts               ← Zod schemas + TypeScript types for all 6 memory types
│   │   └── engine.ts              ← Write pipeline + semantic query handler
│   ├── permissions/
│   │   └── graph.ts               ← Grant/revoke/validate agent permission scopes
│   ├── audit/
│   │   └── log.ts                 ← Immutable hash-chained audit log
│   ├── db/
│   │   ├── schema.ts              ← Drizzle ORM schema (SQLite/Postgres compatible)
│   │   ├── index.ts               ← DB init (WAL mode, inline migration)
│   │   ├── repository.ts          ← All data access — no SQL in business logic
│   │   └── vectors.ts             ← Qdrant adapter for semantic search
│   └── api/
│       └── routes/
│           ├── identity.ts        ← POST /v1/identity/create, GET /v1/identity/:userId
│           ├── memory.ts          ← POST /v1/memory/write|query, GET|DELETE /v1/memory/:id
│           ├── permissions.ts     ← POST /v1/permissions/grant, DELETE /v1/permissions/:id
│           ├── account.ts         ← POST /v1/account/export|import
│           └── node.ts            ← GET /v1/node/info, /v1/health, /v1/audit
│
├── sdk/                           ← @memoryos-protocol/sdk — TypeScript SDK (npm publishable)
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── index.ts               ← Public API + re-exports
│       ├── keypair.ts             ← Pure crypto: keygen, sign, verify, sha256Hex
│       ├── auth.ts                ← Pure auth header builder (timestamp injected)
│       ├── memory.ts              ← Pure memory object builders
│       └── client.ts             ← connect() + individual impure API functions
│
├── docs/                          ← Developer documentation
│   ├── getting-started.md         ← Zero-to-running guide
│   ├── self-hosting.md            ← Docker setup, env vars, data persistence
│   └── api-reference.md           ← Full REST API reference
│
├── scripts/
│   └── keygen.ts                  ← CLI: npm run keygen
│
└── tests/
    ├── unit/                      ← Pure function tests (no mocking needed)
    └── integration/               ← Full API tests against a running node
```

---

## SDK Design Principle: Pure Functions

The `sdk/src/` directory is enforced at the linter level (`eslint.config.mjs`) to contain only pure functions:

- **`functional/no-classes`** — error. No classes, no `new`, no `this`.
- **`functional/no-let`** — error. `const` only, no mutation after declaration.
- **`functional/immutable-data`** — error. All data is readonly.
- **`functional/no-loop-statements`** — error. Use `map`/`filter`/`reduce`.

The only intentionally impure functions are isolated at the edges:
- `generateKeypair()` — reads OS entropy (inherently non-deterministic, acceptable)
- `sendRequest()` — network I/O
- `writeMemory()`, `queryMemory()`, etc. — read the clock and call `sendRequest`

All pure builders (`buildMemoryObject`, `buildAuthHeader`, etc.) take timestamps and IDs as explicit parameters — fully testable without mocking.

---

## Versioning Strategy

- **Protocol version** — In `PROTOCOL.md` header, follows semver. Bumped via a Protocol Change Proposal (PCP).
- **Implementation version** — In `package.json`, tracks protocol version for major/minor, patch is impl-only.
- **SDK version** — In `sdk/package.json`, published independently to npm.

## Contribution Model

- Protocol changes require a **Protocol Change Proposal (PCP)** — a markdown document opened as a PR for discussion before any implementation
- Implementation PRs reference the PCP they implement
- All contributors sign a CLA (Apache-compatible)
- Governance: benevolent dictator (founder) for v0.x; move to RFC process at v1.0

## Future Repo Split (Phase 2 trigger)

When any of these happen, split into polyrepo:
- SDK has >100 external contributors wanting independent releases
- Enterprise implementation diverges meaningfully from open-source reference
- Cloud service has proprietary modules that cannot be open-sourced
