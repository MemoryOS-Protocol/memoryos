# MemoryOS Protocol Specification

**Version:** 0.1.0 (Draft)  
**Status:** Working Draft  
**License:** Apache 2.0

---

## Abstract

The MemoryOS Protocol defines a portable, cryptographically-anchored state layer for AI systems. It specifies the data structures, identity model, retrieval interface, write policy, and host migration contract that constitute a compliant MemoryOS node.

The core invariant: **a user's AI state account must be fully exportable, verifiable, and importable to any compliant host without data loss or trust degradation.**

---

## 1. Definitions

| Term | Definition |
|---|---|
| **Memory Account** | The complete AI state object belonging to a single user identity |
| **Memory Object** | A typed, signed, versioned unit of state (the atomic data element) |
| **Node** | A MemoryOS-compatible server (self-hosted or cloud) |
| **Agent** | Any process that reads from or writes to a Memory Account via the protocol API |
| **Permission Scope** | A grant authorizing an agent to perform specific operations on specific memory types |
| **State Snapshot** | A signed, portable export of a complete Memory Account |

---

## 2. Identity

### 2.1 Key Pair

Every Memory Account is anchored to an **Ed25519 key pair**:

- **Public key** — The user's stable identity, derivable to a deterministic `user_id`
- **Private key** — Used to sign all memory writes and state exports; never transmitted to the node

```
user_id = base58(sha256(public_key))
```

The node stores only the public key. The user retains the private key. The node cannot forge memory writes on behalf of the user.

### 2.2 Account Creation

```http
POST /v1/identity/create
Content-Type: application/json

{
  "public_key": "<base58-encoded Ed25519 public key>",
  "created_at": "<ISO-8601 timestamp>",
  "signature": "<Ed25519 signature of {public_key + created_at}>"
}
```

Response:
```json
{
  "user_id": "<deterministic base58 ID>",
  "node_id": "<node's own public identifier>",
  "created_at": "<ISO-8601 timestamp>"
}
```

### 2.3 Agent Delegation

Users may delegate write or read authority to agents via a signed **Permission Grant**:

```json
{
  "grant_id": "<uuid>",
  "user_id": "<granting user>",
  "agent_id": "<agent public key or identifier>",
  "scopes": ["read:fact", "write:preference", "read:profile"],
  "expires_at": "<ISO-8601 or null>",
  "signature": "<Ed25519 signature of grant payload by user private key>"
}
```

Agents present their `grant_id` + their own signature on each API call. The node validates both.

---

## 3. Memory Objects

### 3.1 Base Schema

Every Memory Object shares a common envelope:

```json
{
  "id": "<uuid>",
  "type": "<memory type>",
  "version": "<integer, increments on update>",
  "user_id": "<owner>",
  "created_at": "<ISO-8601>",
  "updated_at": "<ISO-8601>",
  "expires_at": "<ISO-8601 or null>",
  "importance": "<float 0.0–1.0>",
  "signature": "<Ed25519 signature of canonical payload by user or delegated agent>",
  "agent_id": "<writing agent identifier or null if user-direct>",
  "payload": { ... }
}
```

The **signature** covers a canonical JSON serialization of all fields except `signature` itself, sorted by key, with `updated_at` included. This makes every write verifiable and tamper-evident.

### 3.2 Memory Types

#### `profile`
Long-term traits that define the user's persistent identity to agents.

```json
{
  "type": "profile",
  "payload": {
    "name": "string",
    "timezone": "string",
    "language": "string",
    "occupation": "string",
    "communication_style": "string",
    "custom": {}
  }
}
```

#### `preference`
Configurable behavioral settings that agents should respect.

```json
{
  "type": "preference",
  "payload": {
    "category": "string",
    "key": "string",
    "value": "<any JSON value>",
    "description": "string"
  }
}
```

Example: `{ "category": "output", "key": "response_format", "value": "bullet_points" }`

#### `fact`
Persistent knowledge the user has asserted or that agents have learned.

```json
{
  "type": "fact",
  "payload": {
    "statement": "string",
    "confidence": "<float 0.0–1.0>",
    "source": "user_asserted | agent_learned | imported",
    "tags": ["string"],
    "contradicts": ["<fact_id>"]
  }
}
```

#### `event`
A time-bound activity in the user's history.

```json
{
  "type": "event",
  "payload": {
    "title": "string",
    "description": "string",
    "occurred_at": "<ISO-8601>",
    "duration_seconds": "<integer or null>",
    "participants": ["string"],
    "tags": ["string"],
    "outcome": "string"
  }
}
```

#### `summary`
A compressed, agent-generated consolidation of other memory objects or conversation history.

```json
{
  "type": "summary",
  "payload": {
    "content": "string",
    "summarizes": ["<memory_object_id>"],
    "compression_ratio": "<float>",
    "model_id": "string"
  }
}
```

#### `embedding`
A vector index reference for semantic retrieval. Not returned in standard queries — used internally by the Memory Engine.

```json
{
  "type": "embedding",
  "payload": {
    "references_id": "<memory_object_id>",
    "model_id": "string",
    "model_version": "string",
    "vector": [0.123, -0.456, "..."],
    "dimensions": 1536
  }
}
```

---

## 4. Retrieval API

All requests require a valid Authorization header:

```
Authorization: MemoryOS agent_id=<id>, grant_id=<id>, signature=<request-level Ed25519 sig>
```

### 4.1 Semantic Query

```http
POST /v1/memory/query
```

Request:
```json
{
  "user_id": "string",
  "query": "string",
  "types": ["fact", "event", "profile"],
  "limit": 10,
  "min_importance": 0.3,
  "time_range": {
    "from": "<ISO-8601 or null>",
    "to": "<ISO-8601 or null>"
  },
  "tags": ["string"]
}
```

Response:
```json
{
  "results": [
    {
      "memory_object": { ... },
      "relevance_score": 0.87
    }
  ],
  "query_id": "<uuid for audit log>"
}
```

The node performs:
1. Permission scope check against `grant_id`
2. Vector similarity search over relevant embedding index
3. Structured filter application (type, time_range, tags, importance)
4. Result ranking by combined semantic + recency + importance score

### 4.2 Direct Fetch

```http
GET /v1/memory/{memory_object_id}
```

Returns a single Memory Object by ID. Checks read permission scope.

### 4.3 List by Type

```http
GET /v1/memory?user_id={id}&type={type}&limit={n}&offset={n}
```

Paginated list of memory objects of a given type, ordered by `updated_at` descending.

---

## 5. Write Policy

### 5.1 Write Request

```http
POST /v1/memory/write
```

Request:
```json
{
  "user_id": "string",
  "memory_object": { ... },
  "policy_hints": {
    "allow_overwrite": true,
    "require_confirmation": false,
    "merge_strategy": "replace | merge | append"
  }
}
```

### 5.2 Write Validation Pipeline

Every write is processed through this sequential pipeline. Failure at any stage returns a structured error without persisting:

```
1. SIGNATURE VERIFY    — Verify memory_object.signature against writing agent's key
2. PERMISSION CHECK    — Confirm grant_id covers write:{type} for this user
3. CONFLICT DETECT     — Check for contradicting facts or duplicate preferences
4. IMPORTANCE SCORE    — Assign importance float (LLM-assisted or heuristic)
5. CLASSIFY DURATION   — long_term | short_term | ephemeral
6. PERSIST             — Write to storage + generate and store embedding
7. AUDIT LOG           — Append immutable audit record
```

### 5.3 Write Response

```json
{
  "memory_object_id": "<uuid>",
  "version": 1,
  "classification": "long_term",
  "importance": 0.72,
  "conflicts_detected": [],
  "audit_id": "<uuid>"
}
```

### 5.4 Conflict Resolution

When a new `fact` contradicts an existing one (detected via semantic similarity + explicit `contradicts` field):

- If `policy_hints.merge_strategy == "replace"`: mark old fact `superseded_by`, write new
- If `policy_hints.merge_strategy == "merge"`: create a `summary` object consolidating both + retain originals
- If `policy_hints.merge_strategy == "append"`: write new fact alongside old, flag conflict for user review

Unresolved conflicts are surfaced via:

```http
GET /v1/memory/conflicts?user_id={id}
```

---

## 6. Audit Log

Every read, write, delete, and export operation is appended to an **immutable audit log**. Log entries are hash-chained (each entry includes the SHA-256 of the previous entry) making tampering detectable.

### Audit Entry Schema

```json
{
  "audit_id": "<uuid>",
  "user_id": "string",
  "operation": "read | write | delete | export | import | grant | revoke",
  "agent_id": "string",
  "memory_object_id": "<uuid or null>",
  "timestamp": "<ISO-8601>",
  "previous_hash": "<sha256 hex>",
  "entry_hash": "<sha256 hex of this entry>"
}
```

### Audit Query

```http
GET /v1/audit?user_id={id}&from={iso}&to={iso}&operation={op}
```

Users may query their full audit history. Nodes MUST NOT delete or modify audit entries.

---

## 7. Export / Import (State Snapshot)

This is the protocol's portability guarantee. A compliant node MUST implement this.

### 7.1 Export

```http
POST /v1/account/export
```

Request:
```json
{
  "user_id": "string",
  "include_embeddings": false,
  "include_audit_log": true
}
```

Response — a signed State Snapshot:

```json
{
  "snapshot_id": "<uuid>",
  "protocol_version": "0.1.0",
  "user_id": "string",
  "exported_at": "<ISO-8601>",
  "source_node_id": "string",
  "memory_objects": [ ... ],
  "audit_log": [ ... ],
  "permissions": [ ... ],
  "signature": "<Ed25519 signature of canonical snapshot payload, signed by user private key>"
}
```

The user signs the snapshot with their private key on the client side before requesting import at a new node. The node does not sign it — only the user can.

### 7.2 Import

```http
POST /v1/account/import
```

Request body: the complete State Snapshot JSON from export.

Validation steps:
1. Verify `snapshot.signature` against user's public key
2. Verify audit log hash chain integrity
3. Verify each memory object's individual signature
4. Check `protocol_version` compatibility
5. Persist all memory objects, rebuild embedding index, carry forward audit log

On success:
```json
{
  "user_id": "string",
  "imported_objects": 342,
  "audit_entries_restored": 1841,
  "embeddings_queued": 342,
  "warnings": []
}
```

A node that fails to import a valid, properly-signed snapshot from another compliant node is **not protocol-compliant**.

---

## 8. Permission Management

### 8.1 Grant Permission

```http
POST /v1/permissions/grant
```

```json
{
  "agent_id": "string",
  "scopes": ["read:fact", "write:preference"],
  "expires_at": "<ISO-8601 or null>",
  "signature": "<user signature of grant payload>"
}
```

### 8.2 Revoke Permission

```http
DELETE /v1/permissions/{grant_id}
```

Requires user signature in Authorization header. Revocation is immediate and logged in the audit trail.

### 8.3 Available Scopes

| Scope | Allows |
|---|---|
| `read:*` | Read all memory types |
| `read:{type}` | Read specific type (e.g., `read:fact`) |
| `write:*` | Write all memory types |
| `write:{type}` | Write specific type |
| `delete:{type}` | Delete memory objects of type |
| `export` | Trigger full account export |
| `audit:read` | Read audit log |

---

## 9. Memory Lifecycle

### 9.1 Importance Scoring

Each memory object is assigned an importance score (0.0–1.0) at write time. Scoring factors:

- **Recency** — newer writes start with higher baseline
- **Explicitness** — user-asserted facts score higher than agent-learned
- **Access frequency** — objects retrieved often see importance boosted
- **Recency decay** — importance decays logarithmically over time without access

### 9.2 Compression

Nodes SHOULD implement a compression pipeline to prevent unbounded memory growth:

1. **Summarization trigger** — when a user accumulates >N events of the same tag within T days
2. **Distillation** — use an LLM to generate a `summary` object from the cluster
3. **Archival** — move summarized source objects to cold storage (still retrievable, not deleted)
4. **Re-embedding** — after model upgrades, the node re-embeds all objects using the new model, version-tagging the embeddings

### 9.3 Deletion

```http
DELETE /v1/memory/{memory_object_id}
```

Soft-deletes the object (marks `deleted: true`, retains for audit integrity). Hard delete requires user signature and is logged.

---

## 10. Node Requirements

A compliant MemoryOS node MUST:

- Implement all endpoints in sections 4–8
- Support Ed25519 signature verification
- Maintain an immutable, hash-chained audit log
- Implement the export/import contract faithfully
- Store user private keys NEVER (only public keys)
- Expose a node identity endpoint: `GET /v1/node/info`

A compliant node SHOULD:

- Implement semantic (vector) retrieval for the `query` endpoint
- Implement the memory compression pipeline
- Support encrypted-at-rest storage
- Expose health and metrics endpoints

---

## 11. Protocol Versioning

The protocol version follows semver (`MAJOR.MINOR.PATCH`).

- `MAJOR` bump — breaking changes to data schemas or API contracts
- `MINOR` bump — new optional endpoints or types added
- `PATCH` bump — clarifications, non-breaking fixes

State Snapshots embed `protocol_version`. Nodes must declare which versions they can import.

```http
GET /v1/node/info

{
  "node_id": "string",
  "node_name": "string",
  "protocol_versions_supported": ["0.1.0"],
  "implementation": "memoryos-core",
  "implementation_version": "0.1.0"
}
```
