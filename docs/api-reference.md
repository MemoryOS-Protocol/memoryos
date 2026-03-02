# MemoryOS API Reference

All endpoints follow the MemoryOS Protocol v0.1.0. The base URL is `http://localhost:3000` for self-hosted nodes.

## Authentication

Every request from an agent requires a signed `Authorization` header:

```
Authorization: MemoryOS agent_id=<id>, grant_id=<id>, timestamp=<iso>, signature=<sig>
```

The signature covers `agent_id + grant_id + timestamp + method + path + sha256(body)` — signed with the agent's Ed25519 private key. The SDK handles this automatically via `buildAuthHeader()`.

---

## Identity

### Create account

```
POST /v1/identity/create
```

Registers a user's public key with the node.

**Body:**
```json
{
  "publicKey": "base58-encoded Ed25519 public key",
  "createdAt": "2026-03-01T00:00:00Z",
  "signature": "base58 Ed25519 sig of {publicKey + createdAt}"
}
```

**Response `201`:**
```json
{
  "userId": "deterministic base58 ID",
  "nodeId": "node UUID",
  "createdAt": "2026-03-01T00:00:00Z"
}
```

### Get account

```
GET /v1/identity/:userId
```

Returns the public key for a user ID.

---

## Memory

### Write a memory object

```
POST /v1/memory/write
```

**Body:**
```json
{
  "userId": "string",
  "memoryObject": {
    "id": "uuid",
    "type": "preference | fact | event | profile | summary",
    "version": 1,
    "userId": "string",
    "createdAt": "ISO-8601",
    "updatedAt": "ISO-8601",
    "importance": 0.5,
    "lifecycle": "long_term",
    "payload": { }
  },
  "policyHints": {
    "mergeStrategy": "replace | merge | append"
  }
}
```

**Response `201`:**
```json
{
  "memoryObjectId": "uuid",
  "version": 1,
  "lifecycle": "long_term",
  "importance": 0.72,
  "conflictsDetected": [],
  "auditId": "uuid"
}
```

Write goes through the full validation pipeline: signature verify → permission check → conflict detect → importance score → persist → vector index → audit.

### Semantic query

```
POST /v1/memory/query
```

**Body:**
```json
{
  "userId": "string",
  "query": "what language does this user prefer?",
  "types": ["preference", "fact"],
  "limit": 10,
  "minImportance": 0.3,
  "tags": ["code"],
  "timeRange": {
    "from": "2026-01-01T00:00:00Z",
    "to": null
  }
}
```

**Response `200`:**
```json
{
  "results": [
    {
      "memoryObject": { ... },
      "relevanceScore": 0.91
    }
  ],
  "queryId": "uuid"
}
```

Results are ranked by a combined score: `relevanceScore * 0.7 + importance * 0.3`.

### Fetch by ID

```
GET /v1/memory/:id?userId=<userId>
```

### List by type

```
GET /v1/memory?userId=<id>&type=<type>&limit=50&offset=0&minImportance=0
```

### Delete

```
DELETE /v1/memory/:id?userId=<userId>
```

Soft-deletes the object (retained for audit integrity). Logged in the audit chain.

---

## Permissions

### Create a grant

```
POST /v1/permissions/grant
```

The grant must be signed by the user's private key. This proves the user authorized the delegation.

**Body:**
```json
{
  "userId": "string",
  "agentId": "agent identifier or public key",
  "scopes": ["read:*", "write:fact", "write:preference"],
  "expiresAt": "2026-12-31T00:00:00Z",
  "signature": "user's Ed25519 sig of grant payload"
}
```

**Available scopes:**

| Scope | Allows |
|---|---|
| `read:*` | Read all memory types |
| `read:<type>` | Read one type e.g. `read:fact` |
| `write:*` | Write all types |
| `write:<type>` | Write one type |
| `delete:<type>` | Delete objects of type |
| `export` | Trigger full account export |
| `audit:read` | Read the audit log |

### Revoke a grant

```
DELETE /v1/permissions/:grantId
```

Immediate. Logged in the audit chain.

### List grants

```
GET /v1/permissions?userId=<id>
```

---

## Account (Export / Import)

### Export state snapshot

```
POST /v1/account/export
```

Returns the complete signed state snapshot for a user.

**Body:**
```json
{
  "userId": "string",
  "includeAuditLog": true
}
```

**Response `200`:**
```json
{
  "snapshotId": "uuid",
  "protocolVersion": "0.1.0",
  "userId": "string",
  "exportedAt": "ISO-8601",
  "sourceNodeId": "string",
  "memoryObjects": [ ... ],
  "auditLog": [ ... ],
  "permissions": [ ... ],
  "signature": null
}
```

The `signature` field is `null` on export — sign it client-side with your private key before importing to another node.

### Import state snapshot

```
POST /v1/account/import
```

Body is a complete State Snapshot JSON. The node verifies the signature chain, re-indexes all vectors, and restores audit history.

A compliant node **must** accept any valid, properly-signed snapshot from any other compliant node.

---

## Node

### Node info

```
GET /v1/node/info
```

```json
{
  "nodeId": "uuid",
  "nodeName": "my-memoryos-node",
  "protocolVersionsSupported": ["0.1.0"],
  "implementation": "memoryos-core",
  "implementationVersion": "0.1.0",
  "uptime": 3600
}
```

### Health

```
GET /v1/health
```

```json
{ "status": "ok", "timestamp": "2026-03-01T00:00:00Z" }
```

### Audit log

```
GET /v1/audit?userId=<id>&limit=100&offset=0
```

### Verify audit chain integrity

```
GET /v1/audit/verify?userId=<id>
```

```json
{ "valid": true }
```

Returns `{ "valid": false, "brokenAtEntry": "<auditId>" }` if tampering is detected.
