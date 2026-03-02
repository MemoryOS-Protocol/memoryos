# Self-Hosting MemoryOS

Running your own MemoryOS node gives you full sovereignty over your memory data. The self-hosted node is identical to the MemoryOS Cloud node — same protocol, same behavior, same export/import compatibility.

---

## Quick start (one command)

```bash
# Copy env template
cp .env.example .env

# Edit .env — at minimum set NODE_SECRET
# OPENAI_API_KEY is optional but enables semantic search

docker-compose up -d
```

This starts two services:
- **memoryos** — the MemoryOS node (port 3000)
- **qdrant** — the vector store for semantic search (port 6333)

Verify both are running:

```bash
curl http://localhost:3000/v1/health
# → {"status":"ok","timestamp":"..."}

curl http://localhost:6333/health
# → {"title":"qdrant - vector search engine","version":"..."}
```

---

## Environment variables

| Variable | Default | Description |
|---|---|---|
| `NODE_NAME` | `memoryos-node` | Human-readable name for this node |
| `NODE_ENV` | `development` | `development` or `production` |
| `PORT` | `3000` | Port the node listens on |
| `DATABASE_URL` | `file:./memoryos.db` | SQLite path or PostgreSQL URL |
| `QDRANT_URL` | `http://localhost:6333` | Qdrant connection |
| `QDRANT_API_KEY` | _(empty)_ | Leave empty for local Qdrant |
| `OPENAI_API_KEY` | _(empty)_ | Required for semantic search. Without it, queries fall back to structured-only |
| `EMBEDDING_MODEL` | `text-embedding-3-small` | OpenAI embedding model |
| `NODE_SECRET` | _(change me)_ | Internal secret — generate with `openssl rand -hex 32` |
| `LOG_LEVEL` | `info` | `trace`, `debug`, `info`, `warn`, `error` |

---

## Data persistence

All data is stored in Docker volumes:

- `memoryos_data` — SQLite database (`/data/memoryos.db` inside the container)
- `qdrant_data` — Qdrant vector index

To back up your data:

```bash
# Stop the node first to avoid mid-write snapshots
docker-compose stop memoryos

# Copy the SQLite database
docker cp memoryos_memoryos_1:/data/memoryos.db ./backup-$(date +%Y%m%d).db

# Or use the protocol export (preferred — includes signature chain)
curl -X POST http://localhost:3000/v1/account/export \
  -H "Content-Type: application/json" \
  -d '{"userId":"YOUR_USER_ID","includeAuditLog":true}' \
  > backup-$(date +%Y%m%d).json

docker-compose start memoryos
```

The protocol export (`/v1/account/export`) is the preferred backup method — it produces a portable, cryptographically verifiable snapshot that can be imported to any compliant node.

---

## Running without Docker (development)

```bash
# Install dependencies
npm install

# Copy env
cp .env.example .env

# Start a local Qdrant (or skip for keyword-only search)
docker run -p 6333:6333 qdrant/qdrant

# Run in dev mode (auto-reloads on changes)
npm run dev
```

---

## Using PostgreSQL (production)

For higher write volume or multi-instance deployments, switch from SQLite to PostgreSQL:

```bash
# In .env
DATABASE_URL=postgresql://user:password@your-pg-host:5432/memoryos
```

The schema is automatically created on startup. No manual migrations needed for v0.1.0.

---

## Migrating from MemoryOS Cloud to self-hosted

```bash
# 1. Export from cloud
curl -X POST https://cloud.memoryos.dev/v1/account/export \
  -H "Authorization: MemoryOS ..." \
  -H "Content-Type: application/json" \
  -d '{"userId":"YOUR_USER_ID","includeAuditLog":true}' \
  > my-snapshot.json

# 2. Start your self-hosted node
docker-compose up -d

# 3. Create your account on the new node (same keypair)
curl -X POST http://localhost:3000/v1/identity/create \
  -H "Content-Type: application/json" \
  -d '{"publicKey":"...","createdAt":"...","signature":"..."}'

# 4. Import your snapshot
curl -X POST http://localhost:3000/v1/account/import \
  -H "Content-Type: application/json" \
  -d @my-snapshot.json
```

Your complete memory history, audit chain, and permission grants are all restored.

---

## Exposing your node publicly

To access your node from external agents or devices, put it behind a reverse proxy with TLS:

```nginx
# nginx example
server {
    listen 443 ssl;
    server_name memory.yourdomain.com;

    ssl_certificate     /etc/ssl/certs/yourdomain.crt;
    ssl_certificate_key /etc/ssl/private/yourdomain.key;

    location / {
        proxy_pass http://localhost:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

Then update agents to point to `https://memory.yourdomain.com`.
