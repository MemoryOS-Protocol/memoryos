# Contributing to MemoryOS

MemoryOS is an open protocol. Contributions to the spec, the reference implementation, the SDK, and the integrations are all welcome.

---

## What we're looking for

- **Protocol improvements** — changes to `PROTOCOL.md` that improve portability, security, or interoperability
- **SDK additions** — new helper functions, framework adapters, language ports (Python, Go, Rust)
- **Integration examples** — LangChain, LlamaIndex, Claude, Cursor, custom agents
- **Node implementations** — alternative implementations in other languages that pass the compliance suite
- **Bug fixes** — anything that makes the node or SDK behave inconsistently with the protocol spec

---

## The one rule that matters

**The protocol is the contract.**

If your change breaks a valid signed snapshot from one compliant node from importing cleanly to another compliant node, it's a breaking change. Breaking changes to the protocol require a version bump and a migration path.

Everything else is negotiable.

---

## Getting set up

```bash
git clone https://github.com/memoryos/memoryos
cd memoryos

# Install dependencies (requires Bun)
bun install

# Start the node
bun --hot src/index.ts

# In another terminal, run the quickstart to verify everything works
bun examples/quickstart.ts
```

---

## Project structure

```
memoryos/
├── src/               # MemoryOS node (Bun + Hono)
│   ├── api/routes/    # HTTP endpoints — one file per resource
│   ├── memory/        # Engine + types
│   ├── identity/      # Ed25519 keypairs + auth
│   ├── permissions/   # Permission graph
│   ├── audit/         # Hash-chained audit log
│   └── db/            # bun:sqlite — raw SQL, no ORM
├── sdk/               # @memoryos-protocol/sdk (pure TypeScript, ships to npm)
│   └── src/
├── examples/          # Integration examples
│   ├── quickstart.ts
│   ├── langchain/
│   └── openai/
├── docs/              # Guides
└── PROTOCOL.md        # The spec — this is the source of truth
```

---

## Code style

**Server (`src/`)** — TypeScript, Bun runtime. No ORM. Raw SQL with `bun:sqlite`. Keep route handlers thin — business logic lives in `memory/`, `permissions/`, and `audit/`.

**SDK (`sdk/src/`)** — Pure functions enforced by ESLint. No classes. No `let`. No mutation. If a function needs the current time or a random ID, it takes them as parameters so callers can control them in tests. The linter enforces this:

```bash
bun run lint:sdk  # must pass with zero warnings
```

---

## Submitting changes

1. Fork the repo and create a branch: `git checkout -b feat/your-feature`
2. Make your changes — keep commits focused and descriptive
3. Type check: `bun tsc --noEmit` (server) and `cd sdk && bun tsc --noEmit` (SDK)
4. Lint: `bun run lint:sdk`
5. Open a PR with a clear description of what changed and why

For protocol changes, open a discussion issue first. Spec changes affect every implementation.

---

## Adding a framework integration

The best integrations are small and focused. A good integration does three things:

1. **Reads memory** before calling the model — inject relevant context into the system prompt
2. **Writes memory** after the model responds — save anything worth keeping
3. **Uses the SDK** rather than calling the HTTP API directly

See `examples/langchain/memory-store.ts` and `examples/openai/with-memory.ts` for reference patterns.

If you build an integration for a framework we don't have an example for yet — Vercel AI SDK, LlamaIndex, Flowise, AutoGen, CrewAI, etc. — open a PR. We'll merge it.

---

## Questions

Open a GitHub issue. We respond to everything.
